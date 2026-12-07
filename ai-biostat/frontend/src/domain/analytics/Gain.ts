import type { AnalyticsData } from '@/api/types'
import { BLOCKS } from '@/domain/progress/Competencies'

/**
 * Нормализованный прирост Хейка (Hake, 1998): g = (после − до) / (100 − до) — какую долю ВОЗМОЖНОГО роста
 * студент реализовал. Нужен из-за эффекта потолка: входная диагностика уже 84–94% (v0.32.0, решение автора 08.12.2026).
 * До = 100% → g не определён (null). g может быть отрицательным (стало хуже).
 */
export function normalizedGain(pre: number, post: number): number | null {
  if (pre >= 100) return null
  return round2((post - pre) / (100 - pre))
}

const round2 = (x: number) => Math.round(x * 100) / 100
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

/** «Общий» — среднее по 4 направлениям (каждое направление с равным весом). */
export const TOTAL = 'Общий'
export const GAIN_KEYS = [...BLOCKS, TOTAL] as string[]

export interface PairedRow {
  code: string
  grp: string | null
  /** по направлению (и «Общий»): до, после, g */
  values: Record<string, { pre: number; post: number; g: number | null }>
}

export interface GainSummary {
  key: string
  /** число студентов с обеими диагностиками */
  n: number
  pre: number | null
  post: number | null
  /** g Хейка по средним группы: (ср. после − ср. до) / (100 − ср. до) */
  gClass: number | null
  /** среднее индивидуальных g (без тех, у кого до = 100%) */
  gMean: number | null
}

function totalOf(p: Record<string, number>): number | null {
  const vs = BLOCKS.map(b => p[b]).filter((v): v is number => typeof v === 'number')
  return vs.length === BLOCKS.length ? mean(vs) : null
}

/** Парные данные: только участники, прошедшие И входную, И итоговую. */
export function pairedRows(data: AnalyticsData, group: string | null): PairedRow[] {
  return data.people
    .filter(p => !group || p.grp === group)
    .flatMap(p => {
      const pre = data.diagnostics[p.code], post = data.exit?.[p.code]
      if (!pre || !post) return []
      const values: PairedRow['values'] = {}
      for (const b of BLOCKS) {
        if (typeof pre[b] === 'number' && typeof post[b] === 'number') values[b] = { pre: pre[b], post: post[b], g: normalizedGain(pre[b], post[b]) }
      }
      const tPre = totalOf(pre), tPost = totalOf(post)
      if (tPre !== null && tPost !== null) values[TOTAL] = { pre: round2(tPre), post: round2(tPost), g: normalizedGain(tPre, tPost) }
      return [{ code: p.code, grp: p.grp, values }]
    })
}

export function gainSummary(rows: PairedRow[]): GainSummary[] {
  return GAIN_KEYS.map(key => {
    const vs = rows.map(r => r.values[key]).filter(Boolean)
    const pre = mean(vs.map(v => v.pre)), post = mean(vs.map(v => v.post))
    const gs = vs.map(v => v.g).filter((g): g is number => g !== null)
    return {
      key, n: vs.length,
      pre: pre === null ? null : Math.round(pre),
      post: post === null ? null : Math.round(post),
      gClass: pre === null || post === null ? null : normalizedGain(pre, post),
      gMean: gs.length ? round2(mean(gs)!) : null,
    }
  })
}

/** Таблица для CSV: по строке на студента, для каждого направления «до; после; g». */
export function gainCsv(rows: PairedRow[]): { header: string[]; body: (string | number)[][] } {
  const header = ['code', 'group', ...GAIN_KEYS.flatMap(k => [`${k} до`, `${k} после`, `${k} g`])]
  const num = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v).replace('.', ','))
  const body = rows.map(r => [r.code, r.grp ?? '', ...GAIN_KEYS.flatMap(k => {
    const v = r.values[k]
    return v ? [num(v.pre), num(v.post), num(v.g)] : ['', '', '']
  })])
  return { header, body }
}
