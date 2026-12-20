import type { Dataset } from './Dataset'
import { quantile, toNumber } from './Descriptives'
import { coefName, type Facts } from './Conclusion'
import { defaultEvent, levelsOf, type Vars } from './Methods'

/**
 * «Для статьи» (v0.46.0): одно-два предложения в стиле раздела «Результаты» — M ± SD или Me [Q1–Q3], n,
 * 95% ДИ, статистика критерия и p. Числа критериев — из расчета R/Python (Facts, те же, что в выводе словами),
 * описательные (SD, квартили, n по группам) — считает браузер по тем же полным наблюдениям, что и код метода.
 * Пустая строка — чисел не хватило (блок не показываем).
 */
type T = (key: string, params?: Record<string, unknown>) => string
const ALPHA = 0.05

interface Stat { n: number; mean: number; sd: number; med: number; q1: number; q3: number }

function stat(values: number[]): Stat {
  const x = values.filter(Number.isFinite).sort((a, b) => a - b), n = x.length
  const mean = n ? x.reduce((a, b) => a + b, 0) / n : NaN
  const sd = n > 1 ? Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : NaN
  return { n, mean, sd, med: quantile(x, 0.5), q1: quantile(x, 0.25), q3: quantile(x, 0.75) }
}

const present = (v: string | undefined) => (v ?? '').trim() !== '' && !/^(na|nan|null)$/i.test((v ?? '').trim())

export function article(method: string, f: Facts, ds: Dataset, v: Vars, t: T, lang: string): string {
  const n = f.num
  const loc = (s: string) => (lang === 'en' ? s : s.replace('.', ','))
  const fmt = (x: number, d = 2) => {
    if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : '—'
    // для статьи — одинаковое число знаков (1,00–1,10, а не «1–1,1»)
    const digits = x !== 0 && Math.abs(x) < 0.1 && d > 0 && d < 4 ? 3 : d
    return loc(x.toFixed(digits)).replace('-', '−')
  }
  const pct = (x: number) => `${loc((100 * x).toFixed(1))}%`
  const p = (x: number) => (x < 0.001 ? 'p < ' + loc('0.001') : `p = ${loc(x.toFixed(3))}`)
  const ci = (lo: number, hi: number) => t('analysis.art.ci', { lo: fmt(lo), hi: fmt(hi) })
  const a = (k: string, params: Record<string, unknown> = {}) => t(`analysis.art.${k}`, params)
  const col = (k: string) => String(v.cols[k] ?? '')
  const hasP = Number.isFinite(n.p)
  const sig = (yes: string, no: string) => a(n.p < ALPHA ? yes : no)
  const msd = (s: Stat) => `${fmt(s.mean)} ± ${fmt(s.sd)}`
  const miqr = (s: Stat) => `${fmt(s.med)} [${fmt(s.q1)}; ${fmt(s.q3)}]`

  /** значения y по группам g — только строки, где есть и y (число), и g */
  const byGroup = (y: string, g: string) => {
    const m = new Map<string, number[]>()
    ds.rows.forEach(r => {
      const x = toNumber(r[y] ?? ''), k = (r[g] ?? '').trim()
      if (Number.isFinite(x) && present(k)) m.set(k, [...(m.get(k) ?? []), x])
    })
    return m
  }
  const pairs = (x: string, y: string) => ds.rows.map(r => [toNumber(r[x] ?? ''), toNumber(r[y] ?? '')]).filter(q => q.every(Number.isFinite))
  /** «событие» out по группам by: k/n (%) */
  const counts = (by: string, out: string, ev: string) => {
    const rows = ds.rows.filter(r => present(r[by]) && present(r[out]))
    return levelsOf({ ...ds, rows }, by).map(g => {
      const rs = rows.filter(r => r[by] === g), k = rs.filter(r => r[out] === ev).length
      return { g, k, n: rs.length, s: `${k}/${rs.length} (${pct(rs.length ? k / rs.length : NaN)})` }
    })
  }

  switch (method) {
    case 'describe': return ''
    case 'normality': {
      if (!hasP) return ''
      const s = stat(ds.rows.map(r => toNumber(r[col('y')] ?? '')))
      return a(n.p < ALPHA ? 'normNo' : 'normYes', { y: col('y'), n: s.n, p: p(n.p) })
    }
    case 'ttest': case 'mannwhitney': {
      if (!hasP || !f.str.la || !f.str.lb) return ''
      const y = col('y'), m = byGroup(y, col('g'))
      const sa = stat(m.get(f.str.la) ?? []), sb = stat(m.get(f.str.lb) ?? [])
      if (method === 'ttest') {
        const st = `${a('meanDiff')} ${fmt(n.ma - n.mb)}; ${ci(n.lo, n.hi)}; t(${fmt(n.df, 0)}) = ${fmt(n.t)}; ${p(n.p)}`
        return a('ttest', { y, a: f.str.la, b: f.str.lb, va: msd(sa), vb: msd(sb), na: sa.n, nb: sb.n, sig: sig('sigYes', 'sigNo'), st })
      }
      return a('mw', { y, a: f.str.la, b: f.str.lb, va: miqr(sa), vb: miqr(sb), na: sa.n, nb: sb.n, sig: sig('sigYes', 'sigNo'), st: p(n.p) })
    }
    case 'paired': case 'wilcoxon': {
      if (!hasP) return ''
      const x = col('a'), y = col('b'), pr = pairs(x, y)
      const sa = stat(pr.map(q => q[0])), sb = stat(pr.map(q => q[1]))
      if (method === 'paired') {
        const st = `${a('meanDiff')} ${fmt(n.ma - n.mb)}; ${ci(n.lo, n.hi)}; t(${fmt(n.df, 0)}) = ${fmt(n.t)}; ${p(n.p)}`
        return a('paired', { a: x, b: y, va: msd(sa), vb: msd(sb), n: pr.length, sig: sig('changeYes', 'changeNo'), st })
      }
      return a('wilcoxon', { a: x, b: y, va: miqr(sa), vb: miqr(sb), n: pr.length, sig: sig('changeYes', 'changeNo'), st: p(n.p) })
    }
    case 'anova': case 'kruskal': {
      if (!hasP) return ''
      const y = col('y'), m = byGroup(y, col('g'))
      const groups = [...m.keys()].sort((x, z) => x.localeCompare(z, undefined, { numeric: true }))
      const list = groups.map(g => { const s = stat(m.get(g)!); return `${g} — ${method === 'anova' ? msd(s) : miqr(s)} (n = ${s.n})` }).join('; ')
      if (method === 'kruskal') return a('kruskal', { y, list, sig: sig('sigYesPl', 'sigNoPl'), st: `H(${fmt(n.df, 0)}) = ${fmt(n.H)}; ${p(n.p)}` })
      let out = a('anova', { y, list, sig: sig('sigYesPl', 'sigNoPl'), st: `F(${fmt(n.df1, 0)}, ${fmt(n.df2, 0)}) = ${fmt(n.F)}; ${p(n.p)}` })
      const yes = f.rows.filter(r => r[0] === 'pair' && Number(r[3]) < ALPHA)
      if (n.p < ALPHA && yes.length) out += ' ' + a('tukey', { list: yes.map(r => `${r[1]} — ${r[2]} (${p(Number(r[3]))})`).join('; ') })
      return out
    }
    case 'chisq': case 'fisher': {
      if (!hasP) return ''
      const x = col('a'), y = col('b'), lv = levelsOf(ds, y)
      const test = method === 'chisq' ? `χ²(${fmt(n.df, 0)}) = ${fmt(n.chi)}; ${p(n.p)}${Number.isFinite(n.V) ? `; ${a('cramer')} = ${fmt(n.V)}` : ''}` : `${a('fisherTest')}, ${p(n.p)}`
      if (lv.length === 2) {
        const ev = defaultEvent(lv)
        return a('assoc2', { a: x, b: y, ev, list: counts(x, y, ev).map(c => `${c.g} — ${c.s}`).join('; '), sig: sig('sigYesF', 'sigNoF'), st: test })
      }
      return a('assoc', { a: x, b: y, sig: sig('sigYesF', 'sigNoF'), st: test })
    }
    case 'mcnemar': {
      if (!hasP) return ''
      const x = col('a'), y = col('b'), ev = defaultEvent(levelsOf(ds, x))
      const rows = ds.rows.filter(r => present(r[x]) && present(r[y]))
      const share = (c: string) => { const k = rows.filter(r => r[c] === ev).length; return `${k}/${rows.length} (${pct(k / rows.length)})` }
      return a('mcnemar', { a: x, b: y, ev, va: share(x), vb: share(y), sig: sig('changeYes', 'changeNo'), st: p(n.p) })
    }
    case 'proportion':
      return Number.isFinite(n.k / n.n) ? a('prop', { y: col('y'), ev: v.event.y, p: pct(n.k / n.n), k: n.k, n: n.n, ci: t('analysis.art.ci', { lo: pct(n.lo), hi: pct(n.hi) }) }) : ''
    case 'twoprops': {
      if (!hasP) return ''
      const y = col('y'), cs = counts(col('g'), y, v.event.y ?? '')
      const ca = cs.find(c => c.g === f.str.la), cb = cs.find(c => c.g === f.str.lb)
      if (!ca || !cb) return ''
      const st = `${a('propDiff')} ${fmt(100 * (n.ma - n.mb), 1)} ${a('pp')}; ${t('analysis.art.ci', { lo: fmt(100 * n.lo, 1), hi: fmt(100 * n.hi, 1) })}; ${p(n.p)}`
      return a('twoprops', { y, ev: v.event.y, a: ca.g, b: cb.g, va: ca.s, vb: cb.s, sig: sig('sigYes', 'sigNo'), st })
    }
    case 'pearson': case 'spearman': {
      if (!hasP || !Number.isFinite(n.r)) return ''
      const x = col('x'), y = col('y'), k = pairs(x, y).length, abs = Math.abs(n.r)
      const st = method === 'pearson'
        ? `r = ${fmt(n.r)}${Number.isFinite(n.lo) ? `; ${ci(n.lo, n.hi)}` : ''}; ${p(n.p)}; n = ${k}`
        : `ρ = ${fmt(n.r)}; ${p(n.p)}; n = ${k}`
      if (n.p >= ALPHA) return a('corNo', { x, y, st, test: a(method) })
      return a('corYes', { x, y, st, test: a(method), s: a(abs < 0.3 ? 'weak' : abs < 0.7 ? 'moderate' : 'strong'), dir: a(n.r > 0 ? 'pos' : 'neg') })
    }
    case 'linreg': case 'logreg': case 'cox': {
      const xs = ([] as string[]).concat(v.cols.xs ?? []), lin = method === 'linreg'
      const rows = f.rows.map(r => ({ id: coefName(r[0], xs), e: Number(r[1]), lo: Number(r[2]), hi: Number(r[3]), p: Number(r[4]) })).filter(r => r.id && Number.isFinite(r.p))
      if (!rows.length) return ''
      const sym = lin ? 'b' : method === 'cox' ? 'HR' : a('or')
      const list = rows.map(r => {
        const { col: c, level } = r.id!
        const seen = rows.filter(z => z.id!.col === c).map(z => z.id!.level)
        const ref = level ? levelsOf(ds, c).find(l => !seen.includes(l)) ?? '' : ''
        const who = level ? `«${c} = ${level}» ${a('vs')} «${ref}»` : `«${c}»`
        return `${who}: ${sym} = ${fmt(r.e)}; ${ci(r.lo, r.hi)}; ${p(r.p)}`
      }).join('; ')
      const need = method === 'cox' ? [col('time'), col('status'), ...xs] : [col('y'), ...xs]
      const nObs = ds.rows.filter(r => need.every(c => present(r[c]))).length
      const out = a(method, { y: col('y'), list, n: nObs, ev: method === 'cox' ? `${col('status')} = ${v.event.status}` : `${col('y')} = ${v.event.y}` })
      return lin && Number.isFinite(n.r2) ? `${out} ${a('r2', { r2: fmt(n.r2) })}` : out
    }
    case 'orrr': {
      if (!hasP) return ''
      const e = col('exp'), o = col('out'), cs = counts(e, o, v.event.out ?? '')
      const ce = cs.find(c => c.g === v.event.exp), cu = cs.filter(c => c.g !== v.event.exp)
      const ku = cu.reduce((s, c) => s + c.k, 0), nu = cu.reduce((s, c) => s + c.n, 0)
      if (!ce) return ''
      return a('orrr', { o, oev: v.event.out, e, ev: v.event.exp, va: ce.s, vb: `${ku}/${nu} (${pct(nu ? ku / nu : NaN)})`,
        rr: fmt(n.rr), rci: ci(n.rlo, n.rhi), or: fmt(n.or), oci: ci(n.olo, n.ohi), st: p(n.p) })
    }
    case 'diagnostic': {
      const g = (k: string) => { const r = f.rows.find(z => z[0] === k); return r ? `${pct(Number(r[1]))} (${t('analysis.art.ci', { lo: pct(Number(r[2])), hi: pct(Number(r[3])) })})` : '' }
      const se = g('se'), sp = g('sp'), ppv = g('ppv'), npv = g('npv')
      const k = ds.rows.filter(r => present(r[col('test')]) && present(r[col('ref')])).length
      return se && sp && ppv && npv ? a('diagnostic', { test: col('test'), ref: col('ref'), se, sp, ppv, npv, n: k }) : ''
    }
    case 'km': {
      if (!Number.isFinite(n.n)) return ''
      const med = !Number.isFinite(n.med) ? a('kmNoMed') : Number.isFinite(n.hi) ? a('kmMed', { m: fmt(n.med), ci: ci(n.lo, n.hi) }) : a('kmMedLo', { m: fmt(n.med), lo: fmt(n.lo) })
      return a('km', { n: n.n, e: n.events, med })
    }
    case 'logrank': {
      if (!hasP) return ''
      const list = f.rows.filter(r => r[0] === 'group').map(r => `${r[1]} — ${Number.isFinite(Number(r[2])) && r[2] !== '' && !/nan|na|inf/i.test(r[2]) ? fmt(Number(r[2])) : a('notReached')}`).join('; ')
      return a('logrank', { list, sig: sig('sigYesPl', 'sigNoPl'), st: `χ²(${fmt(n.df, 0)}) = ${fmt(n.chi)}; ${p(n.p)}` })
    }
    default: return ''
  }
}

/** «Для статьи» по описательной статистике и графикам без расчета R/Python — только браузер. */
export function articleDescribe(method: string, ds: Dataset, cols: Record<string, string | string[]>, isNum: (c: string) => boolean, t: T, lang: string): string {
  const loc = (s: string) => (lang === 'en' ? s : s.replace('.', ','))
  const fmt = (x: number) => (Number.isFinite(x) ? loc(x.toFixed(2)).replace('-', '−') : '—')
  const pct = (x: number) => `${loc((100 * x).toFixed(1))}%`
  const a = (k: string, params: Record<string, unknown> = {}) => t(`analysis.art.${k}`, params)
  const c = (k: string) => (typeof cols[k] === 'string' ? (cols[k] as string) : '')
  const num = (y: string) => {
    const s = stat(ds.rows.map(r => toNumber(r[y] ?? '')))
    return s.n > 1 ? a('descNum', { y, n: s.n, msd: `${fmt(s.mean)} ± ${fmt(s.sd)}`, miqr: `${fmt(s.med)} [${fmt(s.q1)}; ${fmt(s.q3)}]` }) : ''
  }
  const cat = (y: string) => {
    const vals = ds.rows.map(r => (r[y] ?? '').trim()).filter(present)
    if (!vals.length) return ''
    const m = new Map<string, number>(); vals.forEach(x => m.set(x, (m.get(x) ?? 0) + 1))
    const list = [...m.entries()].sort((x, z) => z[1] - x[1]).slice(0, 15).map(([k, n]) => `${k} — ${n} (${pct(n / vals.length)})`).join('; ')
    return a('descCat', { y, n: vals.length, list })
  }
  switch (method) {
    case 'describe': return c('y') ? (isNum(c('y')) ? num(c('y')) : cat(c('y'))) : ''
    case 'histogram': case 'qqplot': return c('y') ? num(c('y')) : ''
    case 'barchart': return c('y') ? cat(c('y')) : ''
    case 'boxplot': {
      const y = c('y'), g = c('g')
      if (!y || !g) return ''
      const m = new Map<string, number[]>()
      ds.rows.forEach(r => { const x = toNumber(r[y] ?? ''), k = (r[g] ?? '').trim(); if (Number.isFinite(x) && present(k)) m.set(k, [...(m.get(k) ?? []), x]) })
      const list = [...m.keys()].sort((x, z) => x.localeCompare(z, undefined, { numeric: true })).map(k => {
        const s = stat(m.get(k)!); return `${k} — ${fmt(s.med)} [${fmt(s.q1)}; ${fmt(s.q3)}] (n = ${s.n})`
      }).join('; ')
      return a('boxDesc', { y, list })
    }
    case 'scatter': {
      const x = c('x'), y = c('y')
      if (!x || !y) return ''
      const pr = ds.rows.map(r => [toNumber(r[x] ?? ''), toNumber(r[y] ?? '')]).filter(q => q.every(Number.isFinite))
      if (pr.length < 3) return ''
      const mx = pr.reduce((s, q) => s + q[0], 0) / pr.length, my = pr.reduce((s, q) => s + q[1], 0) / pr.length
      let sxy = 0, sxx = 0, syy = 0
      pr.forEach(([u, w]) => { sxy += (u - mx) * (w - my); sxx += (u - mx) ** 2; syy += (w - my) ** 2 })
      return a('scatterDesc', { x, y, r: fmt(sxy / Math.sqrt(sxx * syy)), n: pr.length })
    }
    default: return ''
  }
}
