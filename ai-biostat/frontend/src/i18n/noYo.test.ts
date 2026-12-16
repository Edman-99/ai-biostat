import { describe, expect, it } from 'vitest'
import { defaultCaseRegistry, PILOT_CATALOG } from '@/cases/CaseRegistry'
import ru from './locales/ru.json'

// решение автора 16.12.2026: в русских текстах сайта — «е» вместо «ё» (шаблоны проверки ответов понимают оба написания)
describe('без буквы «ё»', () => {
  const texts = (v: unknown): string[] => typeof v === 'string' ? [v]
    : Array.isArray(v) ? v.flatMap(texts)
      : v && typeof v === 'object' ? Object.entries(v).filter(([k]) => k !== 'source').flatMap(([, x]) => texts(x)) : []
  it('интерфейс', () => expect(texts(ru).filter(s => /ё/i.test(s))).toEqual([]))
  it('кейсы', () => {
    const reg = defaultCaseRegistry()
    const ids = PILOT_CATALOG.map(e => e.id)
    expect(ids.length).toBeGreaterThan(10)
    for (const id of ids) expect(texts(reg.get(id, 'ru')).filter(s => /ё/i.test(s))).toEqual([])
  })
})
