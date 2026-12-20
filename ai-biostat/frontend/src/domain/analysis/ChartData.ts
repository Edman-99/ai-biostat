import type { Dataset } from './Dataset'
import { quantile, toNumber } from './Descriptives'

/**
 * Данные для графиков модуля «Анализ R / Python» (v0.25.0). Считаются в браузере по тем же данным, что и расчёт;
 * рисует ui/Charts.tsx (SVG). Квантили — как в R type 7 / pandas.
 */
export interface Bin { from: number; to: number; n: number }
export interface BoxStats { group: string; n: number; min: number; q1: number; median: number; q3: number; max: number; lo: number; hi: number; outliers: number[] }
export interface Bar { label: string; n: number; pct: number }
export interface Point { x: number; y: number }
/** Ступенчатая кривая Каплана–Мейера: точки (время, S(t)) после каждого события; censored — моменты цензурирования. */
/** Строка «столбика 100%»: группа (строка таблицы сопряженности) и доли уровней столбца. */
export interface StackRow { label: string; n: number; parts: Bar[] }

export interface KmCurve { label: string; n: number; events: number; steps: Point[]; censored: Point[] }

/** Оценка Каплана–Мейера (как survfit в R): S(t) = Π (1 − dᵢ/nᵢ). */
export function kaplanMeier(label: string, data: { t: number; e: boolean }[]): KmCurve {
  const sorted = [...data].sort((a, b) => a.t - b.t)
  let atRisk = sorted.length, surv = 1, i = 0
  const steps: Point[] = [{ x: 0, y: 1 }], censored: Point[] = []
  while (i < sorted.length) {
    const t = sorted[i].t
    let d = 0, c = 0
    while (i < sorted.length && sorted[i].t === t) { if (sorted[i].e) d++; else c++; i++ }
    if (d > 0) { surv *= 1 - d / atRisk; steps.push({ x: t, y: surv }) }
    if (c > 0) censored.push({ x: t, y: surv })
    atRisk -= d + c
  }
  return { label, n: sorted.length, events: sorted.filter(x => x.e).length, steps, censored }
}

export type ChartSpec =
  | { kind: 'histogram'; column: string; bins: Bin[] }
  | { kind: 'box'; column: string; group: string; boxes: BoxStats[]; paired?: boolean }
  | { kind: 'bar'; column: string; bars: Bar[] }
  | { kind: 'scatter'; x: string; y: string; points: Point[]; line: { a: number; b: number } | null; r: number }
  | { kind: 'qq'; column: string; points: Point[]; line: { a: number; b: number } }
  | { kind: 'km'; time: string; curves: KmCurve[] }
  | { kind: 'stack'; row: string; col: string; levels: string[]; rows: StackRow[] }

const nums = (ds: Dataset, col: string) => ds.rows.map(r => toNumber(r[col] ?? '')).filter(Number.isFinite)

/** Гистограмма: число интервалов по Стёрджесу (как hist() в R по умолчанию), «красивые» границы. */
export function histogram(values: number[]): Bin[] {
  if (!values.length) return []
  const min = Math.min(...values), max = Math.max(...values)
  if (min === max) return [{ from: min, to: max, n: values.length }]
  const k = Math.ceil(Math.log2(values.length) + 1)
  const raw = (max - min) / k
  const pow = 10 ** Math.floor(Math.log10(raw))
  const width = [1, 2, 2.5, 5, 10].map(m => m * pow).find(w => w >= raw) ?? raw
  const start = Math.floor(min / width) * width
  const bins: Bin[] = []
  for (let from = start; from <= max; from += width) bins.push({ from, to: from + width, n: 0 })
  values.forEach(v => { const i = Math.min(bins.length - 1, Math.floor((v - start) / width)); bins[i].n++ })
  return bins
}

export function boxStats(group: string, values: number[]): BoxStats {
  const s = [...values].sort((a, b) => a - b)
  const q1 = quantile(s, 0.25), q3 = quantile(s, 0.75), iqr = q3 - q1
  const loFence = q1 - 1.5 * iqr, hiFence = q3 + 1.5 * iqr
  const inside = s.filter(v => v >= loFence && v <= hiFence)
  return {
    group, n: s.length, min: s[0], max: s[s.length - 1], q1, median: quantile(s, 0.5), q3,
    lo: inside[0] ?? q1, hi: inside[inside.length - 1] ?? q3, outliers: s.filter(v => v < loFence || v > hiFence),
  }
}

export function frequencies(ds: Dataset, col: string, limit = 15): Bar[] {
  const counts = new Map<string, number>()
  ds.rows.forEach(r => { const v = (r[col] ?? '').trim(); if (v) counts.set(v, (counts.get(v) ?? 0) + 1) })
  const total = [...counts.values()].reduce((a, b) => a + b, 0)
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit)
    .map(([label, n]) => ({ label, n, pct: total ? (100 * n) / total : 0 }))
}

/** Обратная функция стандартного нормального распределения (Acklam), для Q–Q графика. */
export function normQuantile(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  const pl = 0.02425
  if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1) }
  if (p > 1 - pl) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1) }
  const q = p - 0.5, r = q * q
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
}

/** Прямая МНК y = a + b·x и коэффициент корреляции Пирсона. */
export function fitLine(points: Point[]): { a: number; b: number; r: number } | null {
  const n = points.length
  if (n < 3) return null
  const mx = points.reduce((s, p) => s + p.x, 0) / n, my = points.reduce((s, p) => s + p.y, 0) / n
  let sxy = 0, sxx = 0, syy = 0
  points.forEach(p => { sxy += (p.x - mx) * (p.y - my); sxx += (p.x - mx) ** 2; syy += (p.y - my) ** 2 })
  if (!sxx || !syy) return null
  const b = sxy / sxx
  return { a: my - b * mx, b, r: sxy / Math.sqrt(sxx * syy) }
}

/** Какой график показать для метода и выбранных переменных (null — график не нужен). */
export function chartFor(method: string, ds: Dataset, cols: Record<string, string | string[]>, isNum: (c: string) => boolean, events: Record<string, string> = {}): ChartSpec | null {
  const c = (k: string) => (typeof cols[k] === 'string' ? (cols[k] as string) : '')
  const hist = (col: string): ChartSpec => ({ kind: 'histogram', column: col, bins: histogram(nums(ds, col)) })
  const box = (y: string, g: string): ChartSpec => {
    const groups = new Map<string, number[]>()
    ds.rows.forEach(r => {
      const v = toNumber(r[y] ?? ''), k = (r[g] ?? '').trim()
      if (Number.isFinite(v) && k) groups.set(k, [...(groups.get(k) ?? []), v])
    })
    return { kind: 'box', column: y, group: g, boxes: [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(0, 12).map(([k, v]) => boxStats(k, v)) }
  }
  // парные измерения («до» и «после») — два ящика рядом, только полные пары, как в самом критерии;
  // диаграмма рассеяния здесь показывала бы корреляцию, а не разницу
  const pairedBox = (a: string, b: string): ChartSpec => {
    const pairs = ds.rows.map(r => [toNumber(r[a] ?? ''), toNumber(r[b] ?? '')]).filter(p => p.every(Number.isFinite))
    return { kind: 'box', column: a, group: b, paired: true, boxes: pairs.length ? [boxStats(a, pairs.map(p => p[0])), boxStats(b, pairs.map(p => p[1]))] : [] }
  }
  const scatter = (x: string, y: string): ChartSpec => {
    const points = ds.rows.map(r => ({ x: toNumber(r[x] ?? ''), y: toNumber(r[y] ?? '') })).filter(p => Number.isFinite(p.x) && Number.isFinite(p.y))
    const fit = fitLine(points)
    return { kind: 'scatter', x, y, points, line: fit ? { a: fit.a, b: fit.b } : null, r: fit?.r ?? NaN }
  }
  const qq = (col: string): ChartSpec => {
    const s = nums(ds, col).sort((a, b) => a - b), n = s.length
    const points = s.map((y, i) => ({ x: normQuantile((i + 1 - 0.5) / n), y }))
    // линия через квартили, как qqline() в R
    const y1 = quantile(s, 0.25), y2 = quantile(s, 0.75), x1 = normQuantile(0.25), x2 = normQuantile(0.75)
    const b = (y2 - y1) / (x2 - x1)
    return { kind: 'qq', column: col, points, line: { a: y1 - b * x1, b } }
  }
  // таблица сопряженности как «столбики 100%»: строки — группы, доли — уровни второй переменной (v0.45.1)
  const stack = (row: string, col: string): ChartSpec | null => {
    const cnt = new Map<string, Map<string, number>>(), colN = new Map<string, number>()
    ds.rows.forEach(r => {
      const a = (r[row] ?? '').trim(), b = (r[col] ?? '').trim()
      if (!a || !b) return
      const m = cnt.get(a) ?? new Map<string, number>(); m.set(b, (m.get(b) ?? 0) + 1); cnt.set(a, m)
      colN.set(b, (colN.get(b) ?? 0) + 1)
    })
    const levels = [...colN.keys()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).slice(0, 6)
    const rows = [...cnt.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).slice(0, 12).map(([label, m]) => {
      const n = [...m.values()].reduce((x, y) => x + y, 0)
      return { label, n, parts: levels.map(l => ({ label: l, n: m.get(l) ?? 0, pct: n ? ((m.get(l) ?? 0) / n) * 100 : 0 })) }
    })
    return rows.length && levels.length ? { kind: 'stack', row, col, levels, rows } : null
  }
  const survival = (t: string, st: string, g: string): ChartSpec | null => {
    if (!t || !st) return null
    const groups = new Map<string, { t: number; e: boolean }[]>()
    ds.rows.forEach(r => {
      const time = toNumber(r[t] ?? ''), s = (r[st] ?? '').trim(), k = g ? (r[g] ?? '').trim() : ''
      if (!Number.isFinite(time) || !s || (g && !k)) return
      groups.set(k, [...(groups.get(k) ?? []), { t: time, e: s === (events.status ?? '') }])
    })
    const curves = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(0, 6).map(([k, v]) => kaplanMeier(k, v))
    return curves.length ? { kind: 'km', time: t, curves } : null
  }
  const firstX = () => ([] as string[]).concat(cols.xs ?? [])[0] ?? ''
  switch (method) {
    case 'chisq': case 'fisher': case 'mcnemar': return c('a') && c('b') ? stack(c('a'), c('b')) : null
    case 'twoprops': return c('y') && c('g') ? stack(c('g'), c('y')) : null
    case 'orrr': return c('exp') && c('out') ? stack(c('exp'), c('out')) : null
    case 'diagnostic': return c('test') && c('ref') ? stack(c('ref'), c('test')) : null
    case 'logreg': {
      const x = firstX()
      if (!c('y') || !x) return null
      return isNum(x) ? box(x, c('y')) : stack(x, c('y'))
    }
    case 'cox': {
      const g = ([] as string[]).concat(cols.xs ?? []).find(x => !isNum(x)) ?? ''
      return survival(c('time'), c('status'), g)
    }
    case 'describe': return c('y') ? (isNum(c('y')) ? hist(c('y')) : { kind: 'bar', column: c('y'), bars: frequencies(ds, c('y')) }) : null
    case 'histogram': case 'normality': return c('y') ? hist(c('y')) : null
    case 'qqplot': return c('y') ? qq(c('y')) : null
    case 'barchart': case 'proportion': return c('y') ? { kind: 'bar', column: c('y'), bars: frequencies(ds, c('y')) } : null
    case 'boxplot': case 'ttest': case 'mannwhitney': case 'anova': case 'kruskal': return c('y') && c('g') ? box(c('y'), c('g')) : null
    case 'scatter': case 'pearson': case 'spearman': return c('x') && c('y') ? scatter(c('x'), c('y')) : null
    case 'paired': case 'wilcoxon': return c('a') && c('b') ? pairedBox(c('a'), c('b')) : null
    case 'km': return survival(c('time'), c('status'), '')
    case 'logrank': return c('g') ? survival(c('time'), c('status'), c('g')) : null
    case 'linreg': {
      const xs = ([] as string[]).concat(cols.xs ?? []).filter(x => isNum(x))
      return c('y') && xs.length ? scatter(xs[0], c('y')) : null
    }
    default: return null
  }
}
