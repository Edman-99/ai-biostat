import type { Dataset } from './Dataset'
import { toNumber } from './Descriptives'
import { defaultEvent, levelsOf, type CodePair, type Vars } from './Methods'

/**
 * Готовый вывод словами под результатом («Анализ R / Python», v0.42.0).
 * К запускаемому коду (не к показанному) добавляется короткий хвост: он печатает числа служебными строками «@@ключ=значение».
 * Строки убираются из вывода (splitFacts), а числа подставляются в текст. Поэтому числа вывода и расчёта всегда совпадают,
 * и разбирать печать R/Python не нужно. Ошибка хвоста расчёт не ломает — просто не будет вывода.
 */
export interface Facts { num: Record<string, number>; str: Record<string, string>; rows: string[][] }

const q = (x: string) => JSON.stringify(x)
const one = (v: Vars, k: string) => String(v.cols[k] ?? '')

const R_FN = '.f <- function(k, v) cat("@@", k, "=", if (is.numeric(v)) format(v, digits = 12) else as.character(v), "\\n", sep = "")\n.row <- function(...) cat("@@row=", paste(sapply(list(...), function(v) if (is.numeric(v)) format(v, digits = 12) else as.character(v)), collapse = "\\t"), "\\n", sep = "")'
const PY_FN = 'def _f(k, v): print("@@" + k + "=" + str(v))\ndef _row(*a): print("@@row=" + "\\t".join(str(x) for x in a))'

/** Хвосты методов: строки R и строки Python (переменные d, d2 и др. — из основного кода метода). */
function tail(method: string, v: Vars): { r: string[]; py: string[] } | null {
  const y = q(one(v, 'y')), g = q(one(v, 'g')), a = q(one(v, 'a')), b = q(one(v, 'b')), x = q(one(v, 'x'))
  const rCoef = (ci: string, est: string, p: string) => [
    `.s <- summary(m)$coefficients; .ci <- ${ci}`,
    `for (.i in seq_len(nrow(.s))) .row(rownames(.s)[.i], ${est}(.s[.i, 1]), ${est}(.ci[.i, 1]), ${est}(.ci[.i, 2]), .s[.i, ${p}])`,
  ]
  switch (method) {
    case 'normality': return { r: [`.f("p", shapiro.test(d[[${y}]])$p.value)`], py: [`_f("p", stats.shapiro(d[${y}].dropna())[1])`] }
    case 'ttest': return {
      r: [`.g <- factor(d2[[${g}]]); .r <- t.test(d2[[${y}]] ~ .g, var.equal = TRUE)`, '.f("la", levels(.g)[1]); .f("lb", levels(.g)[2])',
        '.f("ma", .r$estimate[[1]]); .f("mb", .r$estimate[[2]]); .f("lo", .r$conf.int[1]); .f("hi", .r$conf.int[2])', '.f("t", .r$statistic[[1]]); .f("df", .r$parameter[[1]]); .f("p", .r$p.value)'],
      py: [`_l = [k for k, _ in d2.groupby(${g})]`, '_c = res.confidence_interval()', '_f("la", _l[0]); _f("lb", _l[1]); _f("ma", a.mean()); _f("mb", b.mean())',
        '_f("lo", _c[0]); _f("hi", _c[1]); _f("t", res.statistic); _f("df", res.df); _f("p", res.pvalue)'],
    }
    case 'paired': return {
      r: [`.k <- !is.na(d[[${a}]]) & !is.na(d[[${b}]]); .a <- d[[${a}]][.k]; .b <- d[[${b}]][.k]; .r <- t.test(.a, .b, paired = TRUE)`,
        '.f("ma", mean(.a)); .f("mb", mean(.b)); .f("lo", .r$conf.int[1]); .f("hi", .r$conf.int[2])', '.f("t", .r$statistic[[1]]); .f("df", .r$parameter[[1]]); .f("p", .r$p.value)'],
      py: ['_c = res.confidence_interval()', `_f("ma", d2[${a}].mean()); _f("mb", d2[${b}].mean())`, '_f("lo", _c[0]); _f("hi", _c[1]); _f("t", res.statistic); _f("df", res.df); _f("p", res.pvalue)'],
    }
    case 'mannwhitney': return {
      r: [`.g <- factor(d2[[${g}]]); .m <- tapply(d2[[${y}]], .g, median)`, '.f("la", levels(.g)[1]); .f("lb", levels(.g)[2]); .f("ma", .m[[1]]); .f("mb", .m[[2]])',
        `.f("p", wilcox.test(d2[[${y}]] ~ .g, exact = FALSE)$p.value)`],
      py: [`_l = [k for k, _ in d2.groupby(${g})]`, '_f("la", _l[0]); _f("lb", _l[1]); _f("ma", a.median()); _f("mb", b.median())', '_f("p", stats.mannwhitneyu(a, b, alternative="two-sided").pvalue)'],
    }
    case 'wilcoxon': return {
      r: [`.k <- !is.na(d[[${a}]]) & !is.na(d[[${b}]]); .a <- d[[${a}]][.k]; .b <- d[[${b}]][.k]`, '.f("ma", median(.a)); .f("mb", median(.b)); .f("d", median(.a - .b))',
        '.f("p", wilcox.test(.a, .b, paired = TRUE, exact = FALSE)$p.value)'],
      py: [`_f("ma", d2[${a}].median()); _f("mb", d2[${b}].median()); _f("d", (d2[${a}] - d2[${b}]).median())`, `_f("p", stats.wilcoxon(d2[${a}], d2[${b}]).pvalue)`],
    }
    case 'anova': return {
      r: ['.s <- summary(m)[[1]]; .f("F", .s[1, 4]); .f("df1", .s[1, 1]); .f("df2", .s[2, 1]); .f("p", .s[1, 5])',
        `.g <- factor(d2[[${g}]]); .m <- tapply(d2[[${y}]], .g, mean); for (.i in seq_along(.m)) .row("group", names(.m)[.i], .m[[.i]])`,
        '.k <- combn(levels(.g), 2); .t <- TukeyHSD(m)[[1]]; for (.i in seq_len(ncol(.k))) .row("pair", .k[1, .i], .k[2, .i], .t[.i, 4])'],
      py: ['from itertools import combinations', `_g = d2[${g}].astype(str); _m = d2.groupby(_g)[${y}].mean()`, `_o = stats.f_oneway(*[grp for _, grp in d2.groupby(_g)[${y}]])`,
        '_f("F", _o.statistic); _f("df1", len(_m) - 1); _f("df2", len(d2) - len(_m)); _f("p", _o.pvalue)', 'for k, z in _m.items(): _row("group", k, z)',
        `_t = pairwise_tukeyhsd(d2[${y}], _g)`, 'for (k1, k2), z in zip(combinations(list(_t.groupsunique), 2), _t.pvalues): _row("pair", k1, k2, z)'],
    }
    case 'kruskal': return {
      r: [`.g <- factor(d2[[${g}]]); .r <- kruskal.test(d2[[${y}]], .g); .f("H", .r$statistic[[1]]); .f("df", .r$parameter[[1]]); .f("p", .r$p.value)`,
        `.m <- tapply(d2[[${y}]], .g, median); for (.i in seq_along(.m)) .row("group", names(.m)[.i], .m[[.i]])`],
      py: [`_m = d2.groupby(${g})[${y}].median(); _o = stats.kruskal(*[grp for _, grp in d2.groupby(${g})[${y}]])`,
        '_f("H", _o.statistic); _f("df", len(_m) - 1); _f("p", _o.pvalue)', 'for k, z in _m.items(): _row("group", k, z)'],
    }
    case 'chisq': return {
      r: ['.f("chi", res$statistic[[1]]); .f("df", res$parameter[[1]]); .f("p", res$p.value); .f("V", sqrt(res$statistic[[1]] / sum(tab) / (min(dim(tab)) - 1))); .f("minexp", min(res$expected))'],
      py: ['_f("chi", chi2); _f("df", dof); _f("p", p); _f("V", (chi2 / tab.values.sum() / (min(tab.shape) - 1)) ** 0.5); _f("minexp", expected.min())'],
    }
    case 'fisher': return { r: ['.f("p", fisher.test(tab)$p.value)'], py: ['_f("p", p)'] }
    case 'mcnemar': return { r: ['.f("p", mcnemar.test(tab)$p.value)'], py: ['_f("p", mcnemar(tab, exact=False, correction=True).pvalue)'] }
    case 'proportion': return {
      r: ['.c <- binom.test(k, n)$conf.int; .f("k", k); .f("n", n); .f("lo", .c[1]); .f("hi", .c[2])'],
      py: ['_c = proportion_confint(k, n, method="beta"); _f("k", k); _f("n", n); _f("lo", _c[0]); _f("hi", _c[1])'],
    }
    case 'twoprops': return {
      r: ['.r <- prop.test(k, n, correct = FALSE); .f("la", names(n)[1]); .f("lb", names(n)[2]); .f("ma", .r$estimate[[1]]); .f("mb", .r$estimate[[2]])', '.f("lo", .r$conf.int[1]); .f("hi", .r$conf.int[2]); .f("p", .r$p.value)'],
      py: ['_c = confint_proportions_2indep(k.iloc[0], n.iloc[0], k.iloc[1], n.iloc[1], method="wald")', '_f("la", k.index[0]); _f("lb", k.index[1]); _f("ma", k.iloc[0] / n.iloc[0]); _f("mb", k.iloc[1] / n.iloc[1])',
        '_f("lo", _c[0]); _f("hi", _c[1]); _f("p", proportions_ztest(k.values, n.values)[1])'],
    }
    case 'pearson': return {
      r: [`.r <- cor.test(d[[${x}]], d[[${y}]]); .f("r", .r$estimate[[1]]); .f("p", .r$p.value); .f("lo", .r$conf.int[1]); .f("hi", .r$conf.int[2])`],
      py: ['_c = res.confidence_interval(); _f("r", res.statistic); _f("p", res.pvalue); _f("lo", _c[0]); _f("hi", _c[1])'],
    }
    case 'spearman': return {
      r: [`.r <- cor.test(d[[${x}]], d[[${y}]], method = "spearman", exact = FALSE); .f("r", .r$estimate[[1]]); .f("p", .r$p.value)`],
      py: [`_o = stats.spearmanr(d2[${x}], d2[${y}]); _f("r", _o.statistic); _f("p", _o.pvalue)`],
    }
    case 'linreg': return {
      r: ['.f("r2", summary(m)$r.squared); .ok <- !is.na(coef(m))', ...rCoef('confint(m)[.ok, , drop = FALSE]', 'identity', '4')],
      py: ['_f("r2", m.rsquared)', 'for k in m.params.index: _row(k, m.params[k], ci.loc[k, 0], ci.loc[k, 1], m.pvalues[k])'],
    }
    case 'logreg': return {
      r: ['.ok <- !is.na(coef(m))', ...rCoef('confint.default(m)[.ok, , drop = FALSE]', 'exp', '4')],
      py: ['for k in m.params.index: _row(k, np.exp(m.params[k]), np.exp(ci.loc[k, 0]), np.exp(ci.loc[k, 1]), m.pvalues[k])'],
    }
    case 'cox': return {
      r: ['.ok <- !is.na(coef(m)); .s <- summary(m)$coefficients[.ok, , drop = FALSE]; .ci <- confint(m)[.ok, , drop = FALSE]',
        'for (.i in seq_len(nrow(.s))) .row(rownames(.s)[.i], exp(.s[.i, 1]), exp(.ci[.i, 1]), exp(.ci[.i, 2]), .s[.i, 5])'],
      py: ['for i, k in enumerate(m.model.exog_names): _row(k, np.exp(m.params[i]), np.exp(ci[i, 0]), np.exp(ci[i, 1]), m.pvalues[i])'],
    }
    case 'orrr': return {
      r: ['.f("re", tab[1, 1] / sum(tab[1, ])); .f("ru", tab[2, 1] / sum(tab[2, ])); .f("or", or); .f("olo", exp(log(or) - 1.96 * se_or)); .f("ohi", exp(log(or) + 1.96 * se_or))',
        '.f("rr", rr); .f("rlo", exp(log(rr) - 1.96 * se_rr)); .f("rhi", exp(log(rr) + 1.96 * se_rr)); .f("p", chisq.test(tab, correct = FALSE)$p.value)'],
      py: ['_f("re", tab.iloc[0, 0] / tab.iloc[0].sum()); _f("ru", tab.iloc[1, 0] / tab.iloc[1].sum()); _f("or", odds); _f("olo", np.exp(np.log(odds) - 1.96 * se_or)); _f("ohi", np.exp(np.log(odds) + 1.96 * se_or))',
        '_f("rr", rr); _f("rlo", np.exp(np.log(rr) - 1.96 * se_rr)); _f("rhi", np.exp(np.log(rr) + 1.96 * se_rr)); _f("p", p)'],
    }
    case 'diagnostic': return {
      r: ['.one <- function(k, a, n) { c <- binom.test(a, n)$conf.int; .row(k, a / n, c[1], c[2]) }', '.one("se", TP, TP + FN); .one("sp", TN, TN + FP); .one("ppv", TP, TP + FP); .one("npv", TN, TN + FN)'],
      py: ['for k, a_, n_ in [("se", TP, TP + FN), ("sp", TN, TN + FP), ("ppv", TP, TP + FP), ("npv", TN, TN + FN)]: _row(k, a_ / n_, *proportion_confint(a_, n_, method="beta"))'],
    }
    case 'km': return {
      r: ['.t <- summary(fit)$table; .f("n", .t[["records"]]); .f("events", .t[["events"]]); .f("med", .t[["median"]]); .f("lo", .t[["0.95LCL"]]); .f("hi", .t[["0.95UCL"]])'],
      py: ['_c = sf.quantile_ci(0.5, method="log"); _f("n", len(d2)); _f("events", int(d2["event01"].sum())); _f("med", sf.quantile(0.5)); _f("lo", _c[0]); _f("hi", _c[1])'],
    }
    case 'logrank': {
      const t = q(one(v, 'time'))
      return {
        r: [`.r <- survdiff(Surv(d2[[${t}]], d2$event01) ~ d2[[${g}]]); .f("chi", .r$chisq); .f("df", length(.r$n) - 1); .f("p", pchisq(.r$chisq, length(.r$n) - 1, lower.tail = FALSE))`,
          '.t <- summary(fit)$table; for (.i in seq_len(nrow(.t))) .row("group", sub("^.*?=", "", rownames(.t)[.i], perl = TRUE), .t[.i, "median"])'],
        py: [`_f("chi", chisq); _f("df", d2[${g}].nunique() - 1); _f("p", p)`, `for name, grp in d2.groupby(${g}): _row("group", name, SurvfuncRight(grp[${t}], grp["event01"]).quantile(0.5))`],
      }
    }
    default: return null
  }
}

/** Код для запуска: показанный код + хвост, который печатает числа для вывода. */
export function withFacts(method: string, code: CodePair, v: Vars): CodePair {
  const x = tail(method, v)
  if (!x) return code
  return {
    r: `${code.r}\n${R_FN}\ninvisible(tryCatch(suppressWarnings({\n${x.r.join('\n')}\n}), error = function(e) NULL))`,
    python: `${code.python}\n${PY_FN}\ntry:\n${x.py.map(l => `    ${l}`).join('\n')}\nexcept Exception:\n    pass`,
  }
}

/** Отделить служебные строки от настоящего вывода R/Python. */
export function splitFacts(output: string): { output: string; facts: Facts } {
  const facts: Facts = { num: {}, str: {}, rows: [] }
  const rest = output.split('\n').filter(line => {
    const m = /^@@(\w+)=(.*)$/.exec(line.replace(/\r$/, ''))
    if (!m) return true
    if (m[1] === 'row') facts.rows.push(m[2].split('\t').map(s => s.trim()))
    else { facts.str[m[1]] = m[2].trim(); facts.num[m[1]] = parse(m[2]) }
    return false
  })
  return { output: rest.join('\n').trimEnd(), facts }
}
const parse = (s: string | undefined) => {
  const x = (s ?? '').trim()
  if (/^-?inf$/i.test(x)) return x.startsWith('-') ? -Infinity : Infinity
  return x === '' || /^(na|nan|none)$/i.test(x) ? NaN : Number(x)
}

type T = (key: string, params?: Record<string, unknown>) => string
const ALPHA = 0.05

/** Имя коэффициента модели → переменная и уровень (R: «sexМ», Python: «C(Q("sex"))[T.М]»). null — свободный член. */
export function coefName(raw: string, xs: string[]): { col: string; level: string } | null {
  const py = /^(?:C\()?Q\("(.*?)"\)\)?(?:\[T\.(.*)\])?$/.exec(raw)
  if (py && xs.includes(py[1])) return { col: py[1], level: py[2] ?? '' }
  const name = raw.replace(/`/g, '')
  const col = [...xs].sort((a, b) => b.length - a.length).find(c => name.startsWith(c))
  return col ? { col, level: name.slice(col.length) } : null
}

/** Предложения вывода; пустой массив — чисел не хватило (вывод не показываем). */
export function conclude(method: string, f: Facts, ds: Dataset, v: Vars, t: T, lang: string): string[] {
  const n = f.num
  const loc = (s: string) => (lang === 'en' ? s : s.replace('.', ','))
  const fmt = (x: number, d = 2) => {
    if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : '—'
    const digits = x !== 0 && Math.abs(x) < 0.1 && d < 4 ? 3 : d
    return loc(String(Number(x.toFixed(digits)))).replace('-', '−')
  }
  const pct = (x: number) => `${loc((100 * x).toFixed(1))}%`
  const p = (x: number) => (x < 0.001 ? 'p < ' + loc('0.001') : `p = ${loc(x.toFixed(3))}`)
  const c = (k: string, params: Record<string, unknown> = {}) => t(`analysis.concl.${k}`, params)
  const sig = n.p < ALPHA
  const hasP = Number.isFinite(n.p)
  const y = one(v, 'y')
  const y2 = { y, a: f.str.la, b: f.str.lb }
  /** доля «события» переменной out по уровням by (для 2 уровней исхода) */
  const shares = (by: string, out: string) => {
    const levels = levelsOf(ds, out)
    if (levels.length !== 2) return null
    const ev = defaultEvent(levels)
    const list = levelsOf(ds, by).map(g => {
      const rows = ds.rows.filter(r => r[by] === g && (r[out] ?? '') !== '')
      return `${g} — ${pct(rows.filter(r => r[out] === ev).length / rows.length)}`
    }).join('; ')
    return c('shares', { out, ev, by, list })
  }

  switch (method) {
    case 'normality': return hasP ? [c(sig ? 'normNo' : 'normYes', { y, p: p(n.p) })] : []
    case 'ttest': {
      if (!hasP) return []
      const st = `t(${fmt(n.df, 0)}) = ${fmt(n.t)}; ${p(n.p)}`
      return [c('means', { ...y2, ma: fmt(n.ma), mb: fmt(n.mb) }), c('meanDiff', { d: fmt(n.ma - n.mb), lo: fmt(n.lo), hi: fmt(n.hi) }),
        sig ? c('diffYes', { hi: n.ma > n.mb ? f.str.la : f.str.lb, y, st }) : c('diffNo', { st })]
    }
    case 'paired': case 'wilcoxon': {
      if (!hasP) return []
      const mean = method === 'paired', d = mean ? n.ma - n.mb : n.d, down = d > 0
      const a = one(v, 'a'), b = one(v, 'b')
      const st = mean ? `t(${fmt(n.df, 0)}) = ${fmt(n.t)}; ${p(n.p)}` : p(n.p)
      const ci = mean ? c('ci', down ? { lo: fmt(n.lo), hi: fmt(n.hi) } : { lo: fmt(-n.hi), hi: fmt(-n.lo) }) : ''
      const from = c(mean ? 'pairMeans' : 'pairMedians', { a, b, ma: fmt(n.ma), mb: fmt(n.mb) })
      if (d === 0) return [from, c(sig ? 'changeYes' : 'changeNo', { st })]
      return [from, c(`${mean ? 'mean' : 'median'}${down ? 'Down' : 'Up'}`, { d: fmt(Math.abs(d)), ci }).trim(), c(sig ? 'changeYes' : 'changeNo', { st })]
    }
    case 'mannwhitney': return hasP ? [c('medians', { ...y2, ma: fmt(n.ma), mb: fmt(n.mb) }), c(sig ? 'mwYes' : 'diffNo', { y, st: p(n.p) })] : []
    case 'anova': case 'kruskal': {
      if (!hasP) return []
      const list = f.rows.filter(r => r[0] === 'group').map(r => `${r[1]} — ${fmt(parse(r[2]))}`).join('; ')
      const st = method === 'anova' ? `F(${fmt(n.df1, 0)}, ${fmt(n.df2, 0)}) = ${fmt(n.F)}; ${p(n.p)}` : `H(${fmt(n.df, 0)}) = ${fmt(n.H)}; ${p(n.p)}`
      const out = [c(method === 'anova' ? 'groupMeans' : 'groupMedians', { y, list }), c(sig ? 'groupsYes' : 'groupsNo', { st })]
      if (!sig) return out
      if (method === 'kruskal') return [...out, c('kruskalNext')]
      const pairs = f.rows.filter(r => r[0] === 'pair'), yes = pairs.filter(r => parse(r[3]) < ALPHA)
      if (pairs.length < 2) return out
      out.push(yes.length ? c('pairsYes', { list: yes.map(r => `${r[1]} ${c('and')} ${r[2]} (${p(parse(r[3]))})`).join('; ') }) : c('pairsNone'))
      if (yes.length && yes.length < pairs.length) out.push(c('pairsRest'))
      return out
    }
    case 'chisq': case 'fisher': {
      if (!hasP) return []
      const a = one(v, 'a'), b = one(v, 'b'), s = shares(a, b)
      const st = method === 'chisq' ? `χ²(${fmt(n.df, 0)}) = ${fmt(n.chi)}; ${p(n.p)}` : p(n.p)
      const out = [...(s ? [s] : []), c(sig ? 'assocYes' : 'assocNo', { a, b, st })]
      if (method === 'chisq' && sig) out.push(c('cramer', { V: fmt(n.V) }))
      if (method === 'chisq' && n.minexp < 5) out.push(c('lowExpected', { m: fmt(n.minexp, 1) }))
      return out
    }
    case 'mcnemar': {
      if (!hasP) return []
      const a = one(v, 'a'), b = one(v, 'b'), la = levelsOf(ds, a), ev = defaultEvent(la)
      const rows = ds.rows.filter(r => (r[a] ?? '') !== '' && (r[b] ?? '') !== '')
      const share = (col: string) => pct(rows.filter(r => r[col] === ev).length / rows.length)
      return [...(levelsOf(ds, b).includes(ev) ? [c('pairShares', { ev, a, b, pa: share(a), pb: share(b) })] : []), c(sig ? 'changeYes' : 'changeNo', { st: p(n.p) })]
    }
    case 'proportion': return Number.isFinite(n.k / n.n) ? [c('prop', { y, ev: v.event.y, p: pct(n.k / n.n), k: n.k, n: n.n }), c('propCi', { lo: pct(n.lo), hi: pct(n.hi) })] : []
    case 'twoprops': return hasP ? [c('props', { ...y2, ev: v.event.y, pa: pct(n.ma), pb: pct(n.mb) }),
      c('propDiff', { d: fmt(100 * (n.ma - n.mb), 1), lo: fmt(100 * n.lo, 1), hi: fmt(100 * n.hi, 1) }), c(sig ? 'propYes' : 'diffNo', { hi: n.ma > n.mb ? f.str.la : f.str.lb, st: p(n.p) })] : []
    case 'pearson': case 'spearman': {
      if (!hasP || !Number.isFinite(n.r)) return []
      const x = one(v, 'x'), abs = Math.abs(n.r), sym = method === 'pearson' ? 'r' : 'ρ'
      const st = `${sym} = ${fmt(n.r)}${method === 'pearson' && Number.isFinite(n.lo) ? `; ${c('ci', { lo: fmt(n.lo), hi: fmt(n.hi) }).replace(/^\(|\)$/g, '')}` : ''}; ${p(n.p)}`
      if (!sig) return [c('corNo', { x, y, st })]
      return [c(n.r > 0 ? 'corPos' : 'corNeg', { x, y, st, s: c(abs < 0.3 ? 'weak' : abs < 0.7 ? 'moderate' : 'strong') }), c('notCause')]
    }
    case 'linreg': case 'logreg': case 'cox': {
      const xs = ([] as string[]).concat(v.cols.xs ?? []), lin = method === 'linreg'
      const rows = f.rows.map(r => ({ id: coefName(r[0], xs), e: parse(r[1]), lo: parse(r[2]), hi: parse(r[3]), p: parse(r[4]) })).filter(r => r.id && Number.isFinite(r.p))
      if (!rows.length) return []
      const adj = xs.length > 1 ? c('adjusted') : ''
      const sym = lin ? 'b' : c(method === 'cox' ? 'hr' : 'or')
      const out = rows.map(r => {
        const { col, level } = r.id!
        const seen = rows.filter(z => z.id!.col === col).map(z => z.id!.level)
        const ref = level ? levelsOf(ds, col).find(l => !seen.includes(l)) ?? '' : ''
        const who = level ? c('level', { col, level, ref }) : c('unit', { col })
        const st = `${sym} = ${fmt(r.e)}; ${c('ci', { lo: fmt(r.lo), hi: fmt(r.hi) }).replace(/^\(|\)$/g, '')}; ${p(r.p)}`
        if (r.p >= ALPHA) return c('coefNo', { who, st })
        const up = lin ? r.e > 0 : r.e > 1
        const what = lin ? 'lin' : method === 'cox' ? 'hz' : 'odds'
        return c(`${what}${up ? 'Up' : 'Down'}`, { who, y, d: fmt(Math.abs(r.e)), k: fmt(r.e), ev: lin ? '' : `${method === 'cox' ? one(v, 'status') : y} = ${v.event.y ?? v.event.status}`, st })
      })
      if (lin && Number.isFinite(n.r2)) out.push(c('r2', { r2: pct(n.r2), y }))
      if (adj) out.push(adj)
      return out
    }
    case 'orrr': {
      if (!hasP) return []
      const e = one(v, 'exp'), o = one(v, 'out')
      return [c('risks', { e, ev: v.event.exp, o, oev: v.event.out, re: pct(n.re), ru: pct(n.ru) }),
        c('orrr', { rr: fmt(n.rr), rlo: fmt(n.rlo), rhi: fmt(n.rhi), or: fmt(n.or), olo: fmt(n.olo), ohi: fmt(n.ohi) }),
        c(sig ? 'riskYes' : 'riskNo', { st: p(n.p) }), c('rrDesign')]
    }
    case 'diagnostic': {
      const g = (k: string) => { const r = f.rows.find(z => z[0] === k); return r ? { v: pct(parse(r[1])), lo: pct(parse(r[2])), hi: pct(parse(r[3])) } : null }
      const se = g('se'), sp = g('sp'), ppv = g('ppv'), npv = g('npv')
      return se && sp && ppv && npv ? [c('se', se), c('sp', sp), c('pv', { ppv: ppv.v, npv: npv.v }), c('pvNote')] : []
    }
    case 'km': {
      if (!Number.isFinite(n.n)) return []
      const out = [c('kmN', { n: n.n, e: n.events })]
      if (!Number.isFinite(n.med)) return [...out, c('kmNoMedian')]
      return [...out, c(Number.isFinite(n.hi) ? 'kmMedian' : 'kmMedianLo', { m: fmt(n.med), lo: fmt(n.lo), hi: fmt(n.hi) })]
    }
    case 'logrank': {
      if (!hasP) return []
      const list = f.rows.filter(r => r[0] === 'group').map(r => `${r[1]} — ${Number.isFinite(parse(r[2])) ? fmt(parse(r[2])) : c('notReached')}`).join('; ')
      return [c('kmGroups', { list }), c(sig ? 'survYes' : 'survNo', { st: `χ²(${fmt(n.df, 0)}) = ${fmt(n.chi)}; ${p(n.p)}` })]
    }
    default: return []
  }
}

/** Вывод описательной статистики — считается в браузере, без R/Python. */
export function concludeDescribe(ds: Dataset, col: string, numeric: boolean, t: T, lang: string): string[] {
  const loc = (x: number, d = 2) => { const s = String(Number(x.toFixed(d))).replace('-', '−'); return lang === 'en' ? s : s.replace('.', ',') }
  const raw = ds.rows.map(r => (r[col] ?? '').trim()).filter(Boolean)
  if (!raw.length) return []
  if (!numeric) {
    const m = new Map<string, number>(); raw.forEach(x => m.set(x, (m.get(x) ?? 0) + 1))
    const [top, k] = [...m.entries()].sort((a, b) => b[1] - a[1])[0]
    return [t('analysis.concl.descCat', { y: col, top, k, n: raw.length, p: `${loc(100 * k / raw.length, 1)}%` })]
  }
  const x = raw.map(toNumber).filter(Number.isFinite).sort((a, b) => a - b), n = x.length
  if (n < 2) return []
  const mean = x.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1))
  const med = n % 2 ? x[(n - 1) / 2] : (x[n / 2 - 1] + x[n / 2]) / 2
  const skew = sd > 0 && Math.abs(mean - med) / sd > 0.2
  return [t('analysis.concl.descNum', { y: col, n, mean: loc(mean), sd: loc(sd), med: loc(med) }), t(`analysis.concl.${skew ? 'descSkew' : 'descSym'}`)]
}
