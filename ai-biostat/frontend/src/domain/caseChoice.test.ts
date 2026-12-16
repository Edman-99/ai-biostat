import { describe, expect, it } from 'vitest'
import { applyCaseChoice, isTestGroup } from './progress/CaseChoice'

const list = (started: string[] = []) => ['11', '12', '13'].map(id => ({ id, started: started.includes(id) }))
const oz = (started: string[] = []) => ['1', '21', '23', '4'].map(id => ({ id, started: started.includes(id) }))
const view = (r: ReturnType<typeof applyCaseChoice>) => r.items.map(x => `${x.id}${x.locked ? '🔒' : ''}`)

describe('выбор кейса студентом (решение автора 01.12.2026)', () => {
  it('кейс 1 ОП скрыт, остальные открыты, пока выбор не сделан', () => {
    expect(view(applyCaseChoice(list(), 'student', 'ОП Медицина-1', true))).toEqual(['12', '13'])
    expect(view(applyCaseChoice(oz(), 'student', 'ОП ОЗ и МПД-2', true))).toEqual(['21', '23', '4'])
  })
  it('начал один — остальные закрыты, выбранный известен', () => {
    const r = applyCaseChoice(list(['13']), 'student', 'ОП Медицина-1', true)
    expect(view(r)).toEqual(['12🔒', '13'])
    expect(r.items[0].chosenId).toBe('13')
    expect(view(applyCaseChoice(oz(['4']), 'student', 'ОП ОЗ и МПД-1', true))).toEqual(['21🔒', '23🔒', '4'])
  })
  it('тестовые группы, специалисты и студенты без ОП — все открыто, кейс 1 виден', () => {
    expect(isTestGroup('ОП Медицина-ТЕСТ')).toBe(true)
    expect(isTestGroup('ОП Медицина-1')).toBe(false)
    expect(view(applyCaseChoice(list(['12']), 'student', 'ОП Медицина-ТЕСТ', true))).toEqual(['11', '12', '13'])
    expect(view(applyCaseChoice(list(['12']), 'specialist', 'ТЕСТ', false))).toEqual(['11', '12', '13'])
    expect(view(applyCaseChoice(list(), 'student', 'ТЕСТ', false))).toEqual(['11', '12', '13'])
  })
  it('ОП с одним кейсом (Фармация): единственный кейс открыт', () => {
    expect(view(applyCaseChoice([{ id: '51', started: false }], 'student', 'ОП Фармация-1', true))).toEqual(['51'])
  })
})
