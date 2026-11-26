import { describe, expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { defaultCaseRegistry } from '@/cases/CaseRegistry'
import { caseTutorContext } from './tutor/CaseContext'

const registry = defaultCaseRegistry()

describe('что репетитор знает о кейсе', () => {
  it.each(['1', '4', '11', '12', '13', '21', '22', '23', '41', '42', '43'])('кейс %s: файл, столбцы, код, ответы пропусков, результат; без ответов на задания', id => {
    const def = registry.get(id, 'ru')!
    const ctx = caseTutorContext(def, { caseLabel: 'Кейс 1', codeLang: 'Python', step: 6, stepName: 'Анализ' })
    expect(ctx).toContain(def.data.fileName)
    def.data.columns.forEach(c => expect(ctx).toContain(c))
    def.code.blankAnswers.forEach((a, i) => expect(ctx).toContain(`[${i}] = ${a}`))
    const ready = ctx.slice(ctx.indexOf('Готовый код'), ctx.indexOf('Эталонный результат'))
    expect(ready).not.toMatch(/\[\d\]/)                              // готовый код — без пропусков
    def.code.blankAnswers.forEach(a => expect(ready).toContain(a))
    expect(ctx.length).toBeLessThan(6000)                          // сервер принимает до 6000 символов
    expect(ctx).not.toContain(def.debrief.referenceConclusion)     // эталонный вывод шага 7 не передаём
  })
})

/** AIB_TUTOR_CTX=<файл> — выгрузить контекст для проверки настоящим репетитором. */
describe.runIf(!!process.env.AIB_TUTOR_CTX)('выгрузка контекста', () => {
  it('пишет файл', () => {
    const out = {
      c11s2: caseTutorContext(registry.get('11', 'ru')!, { caseLabel: 'Кейс 1', codeLang: 'R', step: 2, stepName: 'Данные' }),
      c41s6kk: caseTutorContext(registry.get('41', 'kk')!, { caseLabel: '1-кейс', codeLang: 'Python', step: 6, stepName: 'R / Python талдауы' }),
    }
    writeFileSync(process.env.AIB_TUTOR_CTX!, JSON.stringify(out))
  })
})
