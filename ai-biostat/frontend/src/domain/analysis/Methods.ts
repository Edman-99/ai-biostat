import type { Dataset } from './Dataset'
import { isNumericColumn, toNumber } from './Descriptives'

/**
 * Модуль «Анализ R / Python» (v0.24.0): статистические методы. Для каждого метода — роли переменных и генератор кода
 * R и Python. Считает настоящий R/Python в браузере (те же движки, что в шаге 6), поэтому результат совпадает с RStudio/Jupyter.
 * Файл данных в движке называется data.csv; имена столбцов берутся как есть (кириллица, пробелы — через d[["…"]] / d["…"]).
 */
export type MethodGroup = 'describe' | 'plots' | 'compare' | 'categorical' | 'association' | 'epi' | 'survival'
/** num — количественная; cat — категориальная (любое число уровней); bin — ровно 2 значения (выбирается «событие»); any — любая */
export type RoleKind = 'num' | 'cat' | 'bin' | 'any'

export interface Role { key: string; kind: RoleKind; multi?: boolean; levels?: number }

export interface Vars {
  /** выбранный столбец для каждой роли (для multi — массив) */
  cols: Record<string, string | string[]>
  /** значение «событие / положительный» для ролей bin */
  event: Record<string, string>
  isNum: (col: string) => boolean
  /** все значения — числа (в т. ч. 0/1): тогда «событие» в коде пишется числом, а не строкой */
  isStoredNumber?: (col: string) => boolean
}

export interface CodePair { r: string; python: string }

export interface MethodDef {
  key: string
  group: MethodGroup
  roles: Role[]
  build: (v: Vars) => CodePair
  /** только график: рисует браузер, R/Python не запускаются (код — для копирования) */
  chartOnly?: boolean
}

const s = (x: string) => JSON.stringify(x)                       // строка для R и Python
const rc = (c: string) => `d[[${s(c)}]]`                          // столбец в R
const pc = (c: string) => `d[${s(c)}]`                            // столбец в Python
const bt = (c: string) => '`' + c.replace(/`/g, '') + '`'          // имя в формуле R
const pq = (c: string, num: boolean) => (num ? `Q(${s(c)})` : `C(Q(${s(c)}))`)   // имя в формуле statsmodels
/** значение события: у числового столбца — число, иначе строка */
const lit = (v: Vars, role: string) => {
  const col = one(v, role), val = v.event[role] ?? ''
  const stored = v.isStoredNumber ? v.isStoredNumber(col) : v.isNum(col)
  return stored && val !== '' && Number.isFinite(Number(val)) ? String(Number(val)) : s(val)
}
const one = (v: Vars, role: string) => String(v.cols[role] ?? '')
const many = (v: Vars, role: string) => ([] as string[]).concat(v.cols[role] ?? []).filter(Boolean)

const R_HEAD = 'd <- read.csv("data.csv", check.names = FALSE, stringsAsFactors = FALSE)'
const PY_HEAD = 'import pandas as pd\nfrom scipy import stats\nd = pd.read_csv("data.csv")'
const code = (r: string[], py: string[]): CodePair => ({ r: [R_HEAD, ...r].join('\n'), python: [PY_HEAD, ...py].join('\n') })

/** строки без пропусков в нужных столбцах */
const rDrop = (cols: string[]) => `d2 <- d[${cols.map(c => `!is.na(${rc(c)}) & ${rc(c)} != ""`).join(' & ')}, ]`
const pyDrop = (cols: string[]) => `d2 = d[[${cols.map(s).join(', ')}]].dropna()`

export const METHODS: MethodDef[] = [
  // ---------- описание ----------
  {
    key: 'describe', group: 'describe', roles: [{ key: 'y', kind: 'any' }],
    build: v => {
      const y = one(v, 'y')
      return v.isNum(y)
        ? code([`x <- ${rc(y)}`, 'print(summary(x))', 'cat("SD =", round(sd(x, na.rm = TRUE), 4), "  n =", sum(!is.na(x)), "\\n")'],
          [`x = ${pc(y)}`, 'print(x.describe())', 'print("median =", x.median(), "  IQR =", x.quantile(0.75) - x.quantile(0.25))'])
        : code([`tab <- table(${rc(y)}, useNA = "ifany")`, 'print(tab)', 'print(round(100 * prop.table(tab), 1))'],
          [`print(${pc(y)}.value_counts(dropna=False))`, `print((100 * ${pc(y)}.value_counts(normalize=True, dropna=False)).round(1))`])
    },
  },
  {
    key: 'normality', group: 'describe', roles: [{ key: 'y', kind: 'num' }],
    build: v => {
      const y = one(v, 'y')
      return code([`print(shapiro.test(${rc(y)}))`], [`print(stats.shapiro(${pc(y)}.dropna()))`])
    },
  },
  // ---------- графики (v0.25.0): рисует браузер, код — для R/Python ----------
  {
    key: 'histogram', group: 'plots', chartOnly: true, roles: [{ key: 'y', kind: 'num' }],
    build: v => {
      const y = one(v, 'y')
      return code([`hist(${rc(y)}, main = ${s(y)}, xlab = ${s(y)}, col = "lightblue")`],
        ['import matplotlib.pyplot as plt', `plt.hist(${pc(y)}.dropna(), bins="sturges", edgecolor="white")`, `plt.xlabel(${s(y)}); plt.ylabel("n")`, 'plt.show()'])
    },
  },
  {
    key: 'boxplot', group: 'plots', chartOnly: true, roles: [{ key: 'y', kind: 'num' }, { key: 'g', kind: 'cat' }],
    build: v => {
      const y = one(v, 'y'), g = one(v, 'g')
      return code([`boxplot(${bt(y)} ~ ${bt(g)}, data = d, xlab = ${s(g)}, ylab = ${s(y)})`],
        ['import matplotlib.pyplot as plt', `d.boxplot(column=${s(y)}, by=${s(g)})`, 'plt.show()'])
    },
  },
  {
    key: 'barchart', group: 'plots', chartOnly: true, roles: [{ key: 'y', kind: 'cat' }],
    build: v => {
      const y = one(v, 'y')
      return code([`barplot(sort(table(${rc(y)}), decreasing = TRUE), main = ${s(y)})`],
        ['import matplotlib.pyplot as plt', `${pc(y)}.value_counts().plot(kind="bar")`, 'plt.show()'])
    },
  },
  {
    key: 'scatter', group: 'plots', chartOnly: true, roles: [{ key: 'x', kind: 'num' }, { key: 'y', kind: 'num' }],
    build: v => {
      const x = one(v, 'x'), y = one(v, 'y')
      return code([`plot(${rc(x)}, ${rc(y)}, xlab = ${s(x)}, ylab = ${s(y)})`, `abline(lm(${bt(y)} ~ ${bt(x)}, data = d), col = "red")`],
        ['import matplotlib.pyplot as plt', 'import numpy as np', pyDrop([x, y]), `plt.scatter(d2[${s(x)}], d2[${s(y)}])`,
          `b, a = np.polyfit(d2[${s(x)}], d2[${s(y)}], 1)`, `xs = np.linspace(d2[${s(x)}].min(), d2[${s(x)}].max(), 50)`, 'plt.plot(xs, a + b * xs, color="red")',
          `plt.xlabel(${s(x)}); plt.ylabel(${s(y)})`, 'plt.show()'])
    },
  },
  {
    key: 'qqplot', group: 'plots', chartOnly: true, roles: [{ key: 'y', kind: 'num' }],
    build: v => {
      const y = one(v, 'y')
      return code([`qqnorm(${rc(y)}, main = ${s(y)})`, `qqline(${rc(y)}, col = "red")`],
        ['import matplotlib.pyplot as plt', `stats.probplot(${pc(y)}.dropna(), dist="norm", plot=plt)`, 'plt.show()'])
    },
  },
  // ---------- сравнение количественного признака ----------
  {
    key: 'ttest', group: 'compare', roles: [{ key: 'y', kind: 'num' }, { key: 'g', kind: 'cat', levels: 2 }],
    build: v => {
      const y = one(v, 'y'), g = one(v, 'g')
      return code([
        rDrop([y, g]),
        `print(tapply(d2[[${s(y)}]], d2[[${s(g)}]], function(x) c(mean = mean(x), sd = sd(x), n = length(x))))`,
        `print(t.test(${bt(y)} ~ ${bt(g)}, data = d2, var.equal = TRUE))`,
        `cat("Welch (unequal variances): p =", t.test(${bt(y)} ~ ${bt(g)}, data = d2)$p.value, "\\n")`,
      ], [
        pyDrop([y, g]),
        `print(d2.groupby(${s(g)})[${s(y)}].agg(["mean", "std", "count"]))`,
        `a, b = [grp[${s(y)}] for _, grp in d2.groupby(${s(g)})]`,
        'res = stats.ttest_ind(a, b, equal_var=True)', 'print(res)', 'print(res.confidence_interval())',
        'print("Welch (unequal variances):", stats.ttest_ind(a, b, equal_var=False))',
      ])
    },
  },
  {
    key: 'paired', group: 'compare', roles: [{ key: 'a', kind: 'num' }, { key: 'b', kind: 'num' }],
    build: v => {
      const a = one(v, 'a'), b = one(v, 'b')
      return code([`print(t.test(${rc(a)}, ${rc(b)}, paired = TRUE))`], [
        pyDrop([a, b]), `res = stats.ttest_rel(d2[${s(a)}], d2[${s(b)}])`, 'print(res)', 'print(res.confidence_interval())',
        `print("mean difference =", (d2[${s(a)}] - d2[${s(b)}]).mean())`,
      ])
    },
  },
  {
    key: 'mannwhitney', group: 'compare', roles: [{ key: 'y', kind: 'num' }, { key: 'g', kind: 'cat', levels: 2 }],
    build: v => {
      const y = one(v, 'y'), g = one(v, 'g')
      return code([
        rDrop([y, g]),
        `print(tapply(d2[[${s(y)}]], d2[[${s(g)}]], quantile, probs = c(0.25, 0.5, 0.75)))`,
        `print(wilcox.test(${bt(y)} ~ ${bt(g)}, data = d2, exact = FALSE))`,
      ], [
        pyDrop([y, g]),
        `print(d2.groupby(${s(g)})[${s(y)}].quantile([0.25, 0.5, 0.75]).unstack())`,
        `a, b = [grp[${s(y)}] for _, grp in d2.groupby(${s(g)})]`,
        'print(stats.mannwhitneyu(a, b, alternative="two-sided"))',
      ])
    },
  },
  {
    key: 'wilcoxon', group: 'compare', roles: [{ key: 'a', kind: 'num' }, { key: 'b', kind: 'num' }],
    build: v => {
      const a = one(v, 'a'), b = one(v, 'b')
      return code([`print(wilcox.test(${rc(a)}, ${rc(b)}, paired = TRUE, exact = FALSE))`,
        `cat("median of differences =", median(${rc(a)} - ${rc(b)}, na.rm = TRUE), "\\n")`], [
        pyDrop([a, b]), `print(stats.wilcoxon(d2[${s(a)}], d2[${s(b)}]))`,
        `print("median of differences =", (d2[${s(a)}] - d2[${s(b)}]).median())`,
      ])
    },
  },
  {
    key: 'anova', group: 'compare', roles: [{ key: 'y', kind: 'num' }, { key: 'g', kind: 'cat' }],
    build: v => {
      const y = one(v, 'y'), g = one(v, 'g')
      return code([
        rDrop([y, g]),
        `print(tapply(d2[[${s(y)}]], d2[[${s(g)}]], function(x) c(mean = mean(x), sd = sd(x), n = length(x))))`,
        `m <- aov(${bt(y)} ~ factor(${bt(g)}), data = d2)`, 'print(summary(m))', 'print(TukeyHSD(m))',
      ], [
        pyDrop([y, g]),
        `print(d2.groupby(${s(g)})[${s(y)}].agg(["mean", "std", "count"]))`,
        `print(stats.f_oneway(*[grp[${s(y)}] for _, grp in d2.groupby(${s(g)})]))`,
        'from statsmodels.stats.multicomp import pairwise_tukeyhsd',
        `print(pairwise_tukeyhsd(d2[${s(y)}], d2[${s(g)}].astype(str)))`,
      ])
    },
  },
  {
    key: 'kruskal', group: 'compare', roles: [{ key: 'y', kind: 'num' }, { key: 'g', kind: 'cat' }],
    build: v => {
      const y = one(v, 'y'), g = one(v, 'g')
      return code([
        rDrop([y, g]),
        `print(tapply(d2[[${s(y)}]], d2[[${s(g)}]], median))`,
        `print(kruskal.test(${bt(y)} ~ factor(${bt(g)}), data = d2))`,
      ], [
        pyDrop([y, g]),
        `print(d2.groupby(${s(g)})[${s(y)}].median())`,
        `print(stats.kruskal(*[grp[${s(y)}] for _, grp in d2.groupby(${s(g)})]))`,
      ])
    },
  },
  // ---------- категориальные ----------
  {
    key: 'chisq', group: 'categorical', roles: [{ key: 'a', kind: 'cat' }, { key: 'b', kind: 'cat' }],
    build: v => {
      const a = one(v, 'a'), b = one(v, 'b')
      return code([
        `tab <- table(${rc(a)}, ${rc(b)})`, 'print(tab)', 'print(round(100 * prop.table(tab, 1), 1))',
        'res <- chisq.test(tab, correct = FALSE)', 'print(res)',
        'cat("min expected count =", round(min(res$expected), 2), "\\n")',
      ], [
        `tab = pd.crosstab(${pc(a)}, ${pc(b)})`, 'print(tab)',
        `print((100 * pd.crosstab(${pc(a)}, ${pc(b)}, normalize="index")).round(1))`,
        'chi2, p, dof, expected = stats.chi2_contingency(tab, correction=False)',
        'print("X-squared =", round(chi2, 4), "  df =", dof, "  p =", p)',
        'print("min expected count =", round(expected.min(), 2))',
      ])
    },
  },
  {
    key: 'fisher', group: 'categorical', roles: [{ key: 'a', kind: 'cat', levels: 2 }, { key: 'b', kind: 'cat', levels: 2 }],
    build: v => {
      const a = one(v, 'a'), b = one(v, 'b')
      return code([`tab <- table(${rc(a)}, ${rc(b)})`, 'print(tab)', 'print(fisher.test(tab))'],
        [`tab = pd.crosstab(${pc(a)}, ${pc(b)})`, 'print(tab)', 'odds_ratio, p = stats.fisher_exact(tab)', 'print("odds ratio =", odds_ratio, "  p =", p)'])
    },
  },
  {
    key: 'mcnemar', group: 'categorical', roles: [{ key: 'a', kind: 'cat', levels: 2 }, { key: 'b', kind: 'cat', levels: 2 }],
    build: v => {
      const a = one(v, 'a'), b = one(v, 'b')
      return code([`tab <- table(${rc(a)}, ${rc(b)})`, 'print(tab)', 'print(mcnemar.test(tab))'], [
        'from statsmodels.stats.contingency_tables import mcnemar',
        `tab = pd.crosstab(${pc(a)}, ${pc(b)})`, 'print(tab)', 'print(mcnemar(tab, exact=False, correction=True))',
      ])
    },
  },
  {
    key: 'proportion', group: 'categorical', roles: [{ key: 'y', kind: 'bin' }],
    build: v => {
      const y = one(v, 'y'), e = lit(v, 'y')
      return code([
        `x <- ${rc(y)}`, 'x <- x[!is.na(x) & x != ""]', `k <- sum(x == ${e}); n <- length(x)`,
        'cat("k =", k, "  n =", n, "  proportion =", round(k / n, 4), "\\n")',
        'print(binom.test(k, n)$conf.int)',
      ], [
        'from statsmodels.stats.proportion import proportion_confint',
        `x = ${pc(y)}.dropna()`, `k = int((x == ${e}).sum()); n = len(x)`,
        'print("k =", k, "  n =", n, "  proportion =", round(k / n, 4))',
        'print("95% CI (exact Clopper-Pearson):", proportion_confint(k, n, method="beta"))',
      ])
    },
  },
  {
    key: 'twoprops', group: 'categorical', roles: [{ key: 'y', kind: 'bin' }, { key: 'g', kind: 'cat', levels: 2 }],
    build: v => {
      const y = one(v, 'y'), g = one(v, 'g'), e = lit(v, 'y')
      return code([
        rDrop([y, g]),
        `k <- tapply(d2[[${s(y)}]] == ${e}, d2[[${s(g)}]], sum); n <- table(d2[[${s(g)}]])`,
        'print(rbind(events = k, n = n, proportion = round(k / n, 4)))',
        'print(prop.test(k, n, correct = FALSE))',
      ], [
        'from statsmodels.stats.proportion import proportions_ztest, confint_proportions_2indep',
        pyDrop([y, g]),
        `k = d2.groupby(${s(g)})[${s(y)}].apply(lambda x: int((x == ${e}).sum())); n = d2.groupby(${s(g)})[${s(y)}].count()`,
        'print(pd.DataFrame({"events": k, "n": n, "proportion": (k / n).round(4)}))',
        'print("z, p:", proportions_ztest(k.values, n.values))',
        'print("95% CI of difference:", confint_proportions_2indep(k.iloc[0], n.iloc[0], k.iloc[1], n.iloc[1], method="wald"))',
      ])
    },
  },
  // ---------- связь ----------
  {
    key: 'pearson', group: 'association', roles: [{ key: 'x', kind: 'num' }, { key: 'y', kind: 'num' }],
    build: v => {
      const x = one(v, 'x'), y = one(v, 'y')
      return code([`print(cor.test(${rc(x)}, ${rc(y)}))`],
        [pyDrop([x, y]), `res = stats.pearsonr(d2[${s(x)}], d2[${s(y)}])`, 'print(res)', 'print(res.confidence_interval())'])
    },
  },
  {
    key: 'spearman', group: 'association', roles: [{ key: 'x', kind: 'num' }, { key: 'y', kind: 'num' }],
    build: v => {
      const x = one(v, 'x'), y = one(v, 'y')
      return code([`print(cor.test(${rc(x)}, ${rc(y)}, method = "spearman", exact = FALSE))`],
        [pyDrop([x, y]), `print(stats.spearmanr(d2[${s(x)}], d2[${s(y)}]))`])
    },
  },
  {
    key: 'linreg', group: 'association', roles: [{ key: 'y', kind: 'num' }, { key: 'xs', kind: 'any', multi: true }],
    build: v => {
      const y = one(v, 'y'), xs = many(v, 'xs')
      return code([
        `m <- lm(${bt(y)} ~ ${xs.map(bt).join(' + ')}, data = d)`, 'print(summary(m))', 'print(confint(m))',
      ], [
        'import statsmodels.formula.api as smf',
        `m = smf.ols(${s(`${pq(y, true)} ~ ${xs.map(x => pq(x, v.isNum(x))).join(' + ')}`)}, data=d).fit()`,
        'ci = m.conf_int()',
        'print(pd.DataFrame({"coef": m.params, "ci_low": ci[0], "ci_high": ci[1], "p": m.pvalues}).round(4))',
        'print("R-squared =", round(m.rsquared, 4), "  adj. R-squared =", round(m.rsquared_adj, 4), "  n =", int(m.nobs))',
      ])
    },
  },
  {
    key: 'logreg', group: 'association', roles: [{ key: 'y', kind: 'bin' }, { key: 'xs', kind: 'any', multi: true }],
    build: v => {
      const y = one(v, 'y'), xs = many(v, 'xs'), e = lit(v, 'y')
      return code([
        rDrop([y, ...xs]),
        `d2$outcome01 <- as.integer(d2[[${s(y)}]] == ${e})`,
        `m <- glm(outcome01 ~ ${xs.map(bt).join(' + ')}, family = binomial, data = d2)`,
        'print(round(summary(m)$coefficients, 4))',
        'print(round(exp(cbind(OR = coef(m), confint.default(m))), 3))',
      ], [
        'import numpy as np', 'import statsmodels.formula.api as smf',
        `d2 = d.dropna(subset=[${[y, ...xs].map(s).join(', ')}]).copy()`,
        `d2["outcome01"] = (d2[${s(y)}] == ${e}).astype(int)`,
        `m = smf.logit(${s(`outcome01 ~ ${xs.map(x => pq(x, v.isNum(x))).join(' + ')}`)}, data=d2).fit(disp=0)`,
        'ci = m.conf_int()',
        'print(pd.DataFrame({"OR": np.exp(m.params), "ci_low": np.exp(ci[0]), "ci_high": np.exp(ci[1]), "p": m.pvalues}).round(4))',
      ])
    },
  },
  // ---------- эпидемиологические меры ----------
  {
    key: 'orrr', group: 'epi', roles: [{ key: 'exp', kind: 'bin' }, { key: 'out', kind: 'bin' }],
    build: v => {
      const x = one(v, 'exp'), o = one(v, 'out'), ex = lit(v, 'exp'), eo = lit(v, 'out')
      return code([
        rDrop([x, o]),
        `e <- d2[[${s(x)}]] == ${ex}; y <- d2[[${s(o)}]] == ${eo}`,
        'n11 <- sum(e & y); n10 <- sum(e & !y); n01 <- sum(!e & y); n00 <- sum(!e & !y)',
        'tab <- matrix(c(n11, n10, n01, n00), 2, byrow = TRUE, dimnames = list(exposure = c("yes", "no"), outcome = c("yes", "no")))',
        'print(tab)',
        'cat("risk exposed =", round(n11 / (n11 + n10), 4), "  risk unexposed =", round(n01 / (n01 + n00), 4), "\\n")',
        '# пустая клетка: поправка Холдейна (+0.5 ко всем клеткам), иначе ОШ/ОР бесконечны',
        'if (min(n11, n10, n01, n00) == 0) { cat("zero cell: 0.5 added to all cells (Haldane correction)\n"); n11 <- n11 + 0.5; n10 <- n10 + 0.5; n01 <- n01 + 0.5; n00 <- n00 + 0.5 }',
        'or <- (n11 * n00) / (n10 * n01); se_or <- sqrt(1 / n11 + 1 / n10 + 1 / n01 + 1 / n00)',
        'rr <- (n11 / (n11 + n10)) / (n01 / (n01 + n00)); se_rr <- sqrt(1 / n11 - 1 / (n11 + n10) + 1 / n01 - 1 / (n01 + n00))',
        'cat("OR =", round(or, 3), "  95% CI:", round(exp(log(or) + c(-1, 1) * 1.96 * se_or), 3), "\\n")',
        'cat("RR =", round(rr, 3), "  95% CI:", round(exp(log(rr) + c(-1, 1) * 1.96 * se_rr), 3), "\\n")',
        'print(chisq.test(tab, correct = FALSE))',
      ], [
        'import numpy as np', pyDrop([x, o]),
        `e = d2[${s(x)}] == ${ex}; y = d2[${s(o)}] == ${eo}`,
        'n11, n10, n01, n00 = int((e & y).sum()), int((e & ~y).sum()), int((~e & y).sum()), int((~e & ~y).sum())',
        'tab = pd.DataFrame([[n11, n10], [n01, n00]], index=["exposed", "unexposed"], columns=["outcome yes", "outcome no"])',
        'print(tab)',
        'print("risk exposed =", round(n11 / (n11 + n10), 4), "  risk unexposed =", round(n01 / (n01 + n00), 4))',
        'chi2, p, dof, _ = stats.chi2_contingency(tab, correction=False)',
        'if min(n11, n10, n01, n00) == 0:',
        '    print("zero cell: 0.5 added to all cells (Haldane correction)"); n11, n10, n01, n00 = n11 + 0.5, n10 + 0.5, n01 + 0.5, n00 + 0.5',
        'odds = (n11 * n00) / (n10 * n01); se_or = np.sqrt(1 / n11 + 1 / n10 + 1 / n01 + 1 / n00)',
        'rr = (n11 / (n11 + n10)) / (n01 / (n01 + n00)); se_rr = np.sqrt(1 / n11 - 1 / (n11 + n10) + 1 / n01 - 1 / (n01 + n00))',
        'print("OR =", round(odds, 3), "  95% CI:", np.round(np.exp(np.log(odds) + np.array([-1, 1]) * 1.96 * se_or), 3))',
        'print("RR =", round(rr, 3), "  95% CI:", np.round(np.exp(np.log(rr) + np.array([-1, 1]) * 1.96 * se_rr), 3))',
        'print("X-squared =", round(chi2, 4), "  p =", p)',
      ])
    },
  },
  {
    key: 'diagnostic', group: 'epi', roles: [{ key: 'test', kind: 'bin' }, { key: 'ref', kind: 'bin' }],
    build: v => {
      const tt = one(v, 'test'), rf = one(v, 'ref'), et = lit(v, 'test'), er = lit(v, 'ref')
      return code([
        rDrop([tt, rf]),
        `pos <- d2[[${s(tt)}]] == ${et}; dis <- d2[[${s(rf)}]] == ${er}`,
        'TP <- sum(pos & dis); FN <- sum(!pos & dis); FP <- sum(pos & !dis); TN <- sum(!pos & !dis)',
        'cat("TP =", TP, " FN =", FN, " FP =", FP, " TN =", TN, "\\n")',
        'show <- function(name, k, n) { ci <- binom.test(k, n)$conf.int; cat(sprintf("%-12s %.3f  95%% CI %.3f-%.3f\\n", name, k / n, min(ci), max(ci))) }',
        'show("sensitivity", TP, TP + FN); show("specificity", TN, TN + FP)',
        'show("PPV", TP, TP + FP); show("NPV", TN, TN + FN)',
      ], [
        'from statsmodels.stats.proportion import proportion_confint', pyDrop([tt, rf]),
        `pos = d2[${s(tt)}] == ${et}; dis = d2[${s(rf)}] == ${er}`,
        'TP, FN, FP, TN = int((pos & dis).sum()), int((~pos & dis).sum()), int((pos & ~dis).sum()), int((~pos & ~dis).sum())',
        'print("TP =", TP, " FN =", FN, " FP =", FP, " TN =", TN)',
        'for name, k, n in [("sensitivity", TP, TP + FN), ("specificity", TN, TN + FP), ("PPV", TP, TP + FP), ("NPV", TN, TN + FN)]:',
        '    lo, hi = proportion_confint(k, n, method="beta")',
        '    print(f"{name:12s} {k / n:.3f}  95% CI {lo:.3f}-{hi:.3f}")',
      ])
    },
  },
  // ---------- анализ выживаемости (v0.37.0, по просьбе автора) ----------
  // R — пакет survival (ставится в WebR сам); Python — statsmodels.duration. Время — до события или до цензурирования,
  // статус — произошло ли событие (выбранное значение = событие, остальное = цензурировано).
  {
    key: 'km', group: 'survival', roles: [{ key: 'time', kind: 'num' }, { key: 'status', kind: 'bin' }],
    build: v => {
      const t = one(v, 'time'), st = one(v, 'status'), e = lit(v, 'status')
      return code([
        'library(survival)', rDrop([t, st]),
        `d2$event01 <- as.integer(d2[[${s(st)}]] == ${e})`,
        `fit <- survfit(Surv(${bt(t)}, event01) ~ 1, data = d2)`,
        'print(fit)   # n, events, median survival and its 95% CI',
        `print(summary(fit, times = pretty(d2[[${s(t)}]], 5)))`,
      ], [
        'import numpy as np', 'from statsmodels.duration.survfunc import SurvfuncRight',
        `d2 = d.dropna(subset=[${s(t)}, ${s(st)}]).copy()`,
        `d2["event01"] = (d2[${s(st)}] == ${e}).astype(int)`,
        `sf = SurvfuncRight(d2[${s(t)}], d2["event01"])`,
        'print("n =", len(d2), "  events =", int(d2["event01"].sum()))',
        'print("median survival =", sf.quantile(0.5), "  95% CI:", sf.quantile_ci(0.5, method="log"))',
        'tab = sf.summary()',
        'print(tab.iloc[np.unique(np.linspace(0, len(tab) - 1, 12).astype(int))])',
      ])
    },
  },
  {
    key: 'logrank', group: 'survival', roles: [{ key: 'time', kind: 'num' }, { key: 'status', kind: 'bin' }, { key: 'g', kind: 'cat' }],
    build: v => {
      const t = one(v, 'time'), st = one(v, 'status'), g = one(v, 'g'), e = lit(v, 'status')
      return code([
        'library(survival)', rDrop([t, st, g]),
        `d2$event01 <- as.integer(d2[[${s(st)}]] == ${e})`,
        `fit <- survfit(Surv(${bt(t)}, event01) ~ ${bt(g)}, data = d2)`,
        'print(fit)   # n, events and median survival in each group',
        `print(survdiff(Surv(${bt(t)}, event01) ~ ${bt(g)}, data = d2))   # log-rank test`,
      ], [
        'from statsmodels.duration.survfunc import SurvfuncRight, survdiff',
        `d2 = d.dropna(subset=[${s(t)}, ${s(st)}, ${s(g)}]).copy()`,
        `d2["event01"] = (d2[${s(st)}] == ${e}).astype(int)`,
        `for name, grp in d2.groupby(${s(g)}):`,
        `    sf = SurvfuncRight(grp[${s(t)}], grp["event01"])`,
        '    print(name, "  n =", len(grp), "  events =", int(grp["event01"].sum()), "  median =", sf.quantile(0.5), "  95% CI:", sf.quantile_ci(0.5, method="log"))',
        `chisq, p = survdiff(d2[${s(t)}], d2["event01"], d2[${s(g)}].astype(str))`,
        'print("log-rank: Chisq =", round(chisq, 4), "  df =", d2[' + s(g) + '].nunique() - 1, "  p =", p)',
      ])
    },
  },
  {
    key: 'cox', group: 'survival', roles: [{ key: 'time', kind: 'num' }, { key: 'status', kind: 'bin' }, { key: 'xs', kind: 'any', multi: true }],
    build: v => {
      const t = one(v, 'time'), st = one(v, 'status'), xs = many(v, 'xs'), e = lit(v, 'status')
      return code([
        'library(survival)', rDrop([t, st, ...xs]),
        `d2$event01 <- as.integer(d2[[${s(st)}]] == ${e})`,
        `m <- coxph(Surv(${bt(t)}, event01) ~ ${xs.map(bt).join(' + ')}, data = d2)`,
        'print(summary(m))   # exp(coef) = hazard ratio (HR) with 95% CI',
        'print(cox.zph(m))   # proportional hazards check: p < 0.05 — assumption violated',
      ], [
        'import numpy as np', 'import statsmodels.formula.api as smf',
        `d2 = d.dropna(subset=[${[t, st, ...xs].map(s).join(', ')}]).copy()`,
        `d2["event01"] = (d2[${s(st)}] == ${e}).astype(int)`,
        `m = smf.phreg(${s(`${pq(t, true)} ~ ${xs.map(x => pq(x, v.isNum(x))).join(' + ')}`)}, data=d2, status=d2["event01"].values, ties="efron").fit()`,
        'ci = m.conf_int()',
        'print(pd.DataFrame({"HR": np.exp(m.params), "ci_low": np.exp(ci[:, 0]), "ci_high": np.exp(ci[:, 1]), "p": m.pvalues}, index=m.model.exog_names).round(4))',
        'print("n =", len(d2), "  events =", int(d2["event01"].sum()))',
      ])
    },
  },
]

export const METHOD_GROUPS: MethodGroup[] = ['describe', 'plots', 'compare', 'categorical', 'association', 'epi', 'survival']
export const methodByKey = (key: string) => METHODS.find(m => m.key === key)

/** Значения столбца (без пустых), по алфавиту/числу. */
export function levelsOf(ds: Dataset, col: string): string[] {
  const vals = [...new Set(ds.rows.map(r => r[col]).filter(v => v !== undefined && v !== ''))]
  return vals.every(x => Number.isFinite(toNumber(x))) ? vals.sort((a, b) => toNumber(a) - toNumber(b)) : vals.sort((a, b) => a.localeCompare(b))
}

/**
 * «Событие» по умолчанию: 1 / да / есть / положительный / болен / умер / yes / иә / бар / оң, иначе последнее значение.
 * v0.46.0: «Есть» и «Положительный» тоже событие — иначе у пары «Есть/Нет» событием становилось «Нет»
 * (по алфавиту последнее) и чувствительность/специфичность выходили перевернутыми.
 */
const EVENT_WORDS = ['1', 'да', 'есть', 'положительный', 'положительная', 'положительно', 'болен', 'больна', 'умер', 'умерла', 'летальный',
  'yes', 'y', 'true', 'positive', 'pos', 'present', 'event', 'dead', 'died', '+', 'иә', 'бар', 'оң', 'ауырады', 'қайтыс болды']
export function defaultEvent(levels: string[]): string {
  return levels.find(l => EVENT_WORDS.includes(l.trim().toLowerCase())) ?? levels[levels.length - 1] ?? ''
}

/** Почему выбор не подходит методу: ключ сообщения analysis.problem.* и параметры. */
export function checkChoice(m: MethodDef, ds: Dataset, v: Vars): { key: string; params?: Record<string, string | number> } | null {
  for (const role of m.roles) {
    const cols = ([] as string[]).concat(v.cols[role.key] ?? []).filter(Boolean)
    if (!cols.length) return { key: 'choose' }
    for (const col of cols) {
      if (!ds.columns.includes(col)) return { key: 'choose' }
      if (role.kind === 'num' && !v.isNum(col)) return { key: 'notNumeric', params: { col } }
      const n = levelsOf(ds, col).length
      if (role.kind === 'bin' && n !== 2) return { key: 'notBinary', params: { col, n } }
      if (role.levels && n !== role.levels) return { key: 'levels', params: { col, n, need: role.levels } }
      if (role.kind === 'cat' && n > 30) return { key: 'tooManyLevels', params: { col, n } }
    }
  }
  const flat = m.roles.flatMap(r => ([] as string[]).concat(v.cols[r.key] ?? []))
  if (new Set(flat).size !== flat.length) return { key: 'same' }
  return null
}

/** Набор для запуска: столбец → числовой ли он (как определяется в «Описательной статистике»). */
export const numericChecker = (ds: Dataset) => {
  const cache = new Map<string, boolean>()
  return (col: string) => {
    if (!cache.has(col)) cache.set(col, isNumericColumn(ds.rows.map(r => r[col])))
    return cache.get(col)!
  }
}

/** Столбец записан числами (включая 0/1) — pandas прочитает его как число. */
export const storedNumberChecker = (ds: Dataset) => {
  const cache = new Map<string, boolean>()
  return (col: string) => {
    if (!cache.has(col)) cache.set(col, ds.rows.map(r => r[col]).filter(x => x !== undefined && x.trim() !== '').every(x => Number.isFinite(toNumber(x))))
    return cache.get(col)!
  }
}
