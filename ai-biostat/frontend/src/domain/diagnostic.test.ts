import { describe, expect, it } from 'vitest'
import { DiagnosticEvaluator } from './diagnostic/Diagnostic'
import { DIAGNOSTIC_A, DIAGNOSTIC_A_FULL, DIAGNOSTIC_B, DIAGNOSTIC_B_FULL } from './diagnostic/questions'

const BLOCKS = ['Биостатистика', 'Работа с данными', 'Интерпретация', 'Работа с ИИ']

describe('диагностика: варианты А и Б', () => {
  it.each([['A', DIAGNOSTIC_A], ['B', DIAGNOSTIC_B]] as const)('вариант %s: 10 вопросов, все компетенции, три языка', (_, qs) => {
    expect(qs.length).toBe(10)
    expect(qs.map(q => q.block).filter(b => b === 'Работа с данными').length).toBe(2)
    BLOCKS.forEach(b => expect(qs.filter(q => q.block === b).length).toBeGreaterThanOrEqual(2))
    expect(new Set(qs).size).toBe(10)
    qs.forEach(q => {
      expect(q.answer).toBeGreaterThanOrEqual(0)
      expect(q.answer).toBeLessThan(q.options.length)
      for (const t of [q.question, ...q.options]) {
        expect(t.ru && t.kk && t.en).toBeTruthy()
        expect(t.kk).not.toBe(t.en)
      }
      expect(new Set(q.options.map(o => o.ru)).size).toBe(q.options.length)
    })
  })

  it('пары: вопрос N варианта А и Б — та же компетенция, столько же вариантов, разный текст', () => {
    DIAGNOSTIC_A.forEach((a, i) => {
      const b = DIAGNOSTIC_B[i]
      expect(b.block).toBe(a.block)
      expect(b.options.length).toBe(a.options.length)
      expect(b.question.ru).not.toBe(a.question.ru)
    })
  })

  it('правильный ответ не всегда на одном месте', () => {
    const pos = new Set(DIAGNOSTIC_A.map(q => q.answer))
    expect(pos.size).toBeGreaterThanOrEqual(4)
  })

  it('проценты по компетенциям и общий балл', () => {
    const ev = new DiagnosticEvaluator(DIAGNOSTIC_A)
    const all = DIAGNOSTIC_A.map(q => q.answer)
    expect(ev.percentages(all)).toEqual({ 'Биостатистика': 100, 'Работа с данными': 100, 'Интерпретация': 100, 'Работа с ИИ': 100 })
    expect(ev.score(all)).toBe(10)
    const firstData = DIAGNOSTIC_A.map((q, i) => (i < 1 ? q.answer : null))
    expect(ev.percentages(firstData)['Работа с данными']).toBe(50)
    expect(ev.percentages(firstData)['Биостатистика']).toBe(0)
    expect(ev.matches(new Array(10).fill(0))).toBe(true)
    expect(ev.matches([1, 2, 1, 1])).toBe(false)   // старое демо из 4 вопросов
  })

  it('прошедшие диагностику из 20 вопросов до сокращения: результат считается по полному набору', () => {
    const ev = new DiagnosticEvaluator(DIAGNOSTIC_A, 'A', DIAGNOSTIC_A_FULL)
    const old = DIAGNOSTIC_A_FULL.map((q, i) => (i < 3 ? q.answer : null))
    expect(ev.matches(old)).toBe(true)
    expect(ev.total(old)).toBe(20)
    expect(ev.score(old)).toBe(3)
    expect(ev.percentages(old)['Работа с данными']).toBe(60)
    expect(ev.total(DIAGNOSTIC_A.map(q => q.answer))).toBe(10)
    expect(new DiagnosticEvaluator(DIAGNOSTIC_B, 'B', DIAGNOSTIC_B_FULL).total(new Array(20).fill(0))).toBe(20)
  })

  it('полные наборы по 20 вопросов сохранены (5 на компетенцию)', () => {
    for (const qs of [DIAGNOSTIC_A_FULL, DIAGNOSTIC_B_FULL]) {
      expect(qs.length).toBe(20)
      BLOCKS.forEach(b => expect(qs.filter(q => q.block === b).length).toBe(5))
    }
  })
})

describe('темы для повторения', () => {
  const ev = new DiagnosticEvaluator(DIAGNOSTIC_A)
  it('одна, несколько с равным результатом или ни одной, если всё верно', () => {
    expect(ev.weakest({ a: 50, b: 100 })).toEqual(['a'])
    expect(ev.weakest({ a: 50, b: 50, c: 67 })).toEqual(['a', 'b'])
    expect(ev.weakest({ a: 100, b: 100 })).toEqual([])
  })
})
