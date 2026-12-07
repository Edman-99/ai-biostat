import { describe, expect, it } from 'vitest'
import { gainCsv, gainSummary, normalizedGain, pairedRows, TOTAL } from './Gain'
import type { AnalyticsData } from '@/api/types'

const full = (b: number, d: number, i: number, a: number) => ({ 'Биостатистика': b, 'Работа с данными': d, 'Интерпретация': i, 'Работа с ИИ': a })

describe('нормализованный прирост Хейка', () => {
  it('g = (после − до) / (100 − до)', () => {
    expect(normalizedGain(90, 95)).toBe(0.5)
    expect(normalizedGain(50, 100)).toBe(1)
    expect(normalizedGain(80, 70)).toBe(-0.5)
    expect(normalizedGain(100, 100)).toBeNull()
  })
  it('только пары «входная + итоговая», сводка и CSV', () => {
    const data = {
      people: [{ code: 'P-1', role: 'student', grp: 'A', last_active: null }, { code: 'P-2', role: 'student', grp: 'A', last_active: null },
        { code: 'P-3', role: 'student', grp: 'B', last_active: null }],
      attempts: [], trainer: {},
      diagnostics: { 'P-1': full(80, 100, 60, 100), 'P-2': full(90, 90, 90, 90), 'P-3': full(50, 50, 50, 50) },
      exit: { 'P-1': full(90, 100, 80, 100), 'P-3': full(100, 100, 100, 100) },
    } as unknown as AnalyticsData
    const rows = pairedRows(data, 'A')
    expect(rows.map(r => r.code)).toEqual(['P-1'])
    expect(rows[0].values['Биостатистика'].g).toBe(0.5)
    expect(rows[0].values['Работа с данными'].g).toBeNull()
    expect(rows[0].values[TOTAL]).toEqual({ pre: 85, post: 92.5, g: 0.5 })
    const all = gainSummary(pairedRows(data, null))
    const bio = all.find(s => s.key === 'Биостатистика')!
    expect(bio).toEqual({ key: 'Биостатистика', n: 2, pre: 65, post: 95, gClass: 0.86, gMean: 0.75 })
    const csv = gainCsv(rows)
    expect(csv.header.slice(0, 5)).toEqual(['code', 'group', 'Биостатистика до', 'Биостатистика после', 'Биостатистика g'])
    expect(csv.body[0].slice(0, 5)).toEqual(['P-1', 'A', '80', '90', '0,5'])
  })
})
