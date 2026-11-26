import { describe, expect, it } from 'vitest'
import { CaseRegistry, catalogFor, PILOT_CATALOG } from '@/cases/CaseRegistry'
import { blanksOf, buildCustomCase, emptySpec, emptyText, keywordsPattern, LAZY, problemsOf, type CustomCaseSpec } from './cases/CustomCase'
import { toRegExp } from './cases/CaseDefinition'
import { CaseScorer } from './scoring/CaseScorer'
import { newCaseProgress, type CaseProgress } from './progress/types'
import { SimulatedCodeRunner } from './code/SimulatedCodeRunner'

const csv = ['group,score', ...Array.from({ length: 20 }, (_, i) => `${i % 2 ? 'A' : 'B'},${10 + i}`)].join('\n')

function sample(): CustomCaseSpec {
  const s = emptySpec('stom', 'ru')
  s.id = '101'
  s.fileName = 'demo.csv'
  s.csv = csv
  s.errors = [{ row: 2, column: 'score', value: '999' }, { row: 5, column: 'group', value: 'Z' }]
  s.types = { id: 'id', group: 'n', score: 'q' }
  s.accepted = { group: ['b'] }
  s.outcome = 'score'
  s.methodCorrect = 1
  s.code = { R: 'd <- read.csv("demo.csv")\nt.test([[score]] ~ [[group]], data = d)', Python: 'import pandas as pd\nd = pd.read_csv("demo.csv")\nprint(d["[[score]]"].groupby(d["[[group]]"]).mean())' }
  s.outputs = { R: 't = 1.2, p-value = 0.24', Python: 'A 20\nB 19' }
  s.chartValues = [40, 60]
  s.aiWrongIndex = 2
  s.text.ru = {
    ...emptyText(), title: 'Демо', situation: 'Абзац один.\n\nАбзац два.', goal: 'Цель',
    dataErrors: ['Невозможный балл', 'Неизвестная группа'], variables: { group: 'Группа', score: 'Балл' },
    methodOptions: ['χ²', 't-критерий', 'Мак-Немар', '', ''], methodQuestion: 'Какой метод?',
    chartTitle: 'Доли', chartLabels: ['A', 'B'],
    checklist: ['Средние', 'p-значение', 'Направление', 'Ограничение'], checklistKeywords: ['средн, mean', 'p =, p-знач', 'выше, ниже', 'огранич, наблюдат'],
    referenceConclusion: 'Средний балл выше в группе A; p = 0,24. Ограничение: наблюдательные данные.',
    fragments: ['ф1', 'ф2', 'ф3 неверно', 'ф4'], aiKeywords: 'не доказ, причин', aiMissed: 'ИИ не прав: это не доказывает причину.',
    tutorQuestions: 'Что такое t-критерий?\nЧто такое p?',
  }
  s.text.kk = { ...emptyText(), title: 'Демо KZ', checklistKeywords: ['орташа', 'p-мән', '', ''], aiKeywords: 'себеп' }
  return s
}

describe('конструктор кейсов: описание → кейс', () => {
  it('пропуски [[…]] → [0], [1] и ответы', () => {
    expect(blanksOf('table(d$[[a]], d$[[b]])')).toEqual({ template: 'table(d$[0], d$[1])', answers: ['a', 'b'] })
  })

  it('ключевые слова всех языков → одно выражение, спецсимволы экранируются', () => {
    const re = toRegExp(keywordsPattern(['p =, χ²', 'p-мән']))
    expect(re.test('получили P = 0,03')).toBe(true)
    expect(re.test('p-мәні 0,03')).toBe(true)
    expect(re.test('ничего')).toBe(false)
    expect(toRegExp(keywordsPattern(['', ''])).test('что угодно')).toBe(false)
  })

  it('данные, ошибки шага 2, переменные, код и рубрика собраны правильно', () => {
    const d = buildCustomCase(sample(), 'ru')
    expect(d.data.columns).toEqual(['id', 'group', 'score'])           // id добавлен
    expect(d.data.preview.length).toBe(15)
    expect(d.data.preview[1].score).toBe('999')
    expect(Object.keys(d.data.errors)).toEqual(['2', '5'])
    expect(d.data.csv!().split('\n')[2]).toBe('2,A,11')                   // в данных шага 6 — правильное значение
    expect(d.code.blankAnswers).toEqual(['score', 'group'])
    expect(d.code.templates.R.join('\n')).toContain('t.test([0] ~ [1]')
    expect(d.situation.paragraphs).toEqual(['Абзац один.', 'Абзац два.'])
    expect(d.method.options).toEqual(['χ²', 't-критерий', 'Мак-Немар'])
    expect(d.interpretation.checklist.length).toBe(4)
    expect(d.tutor.quick[6]).toEqual(['Что такое t-критерий?', 'Что такое p?'])
  })

  it('казахский: свои тексты, где есть; остальное — из языка написания; ключевые слова общие', () => {
    const kk = buildCustomCase(sample(), 'kk')
    expect(kk.title).toBe('Демо KZ')
    expect(kk.situation.paragraphs[0]).toBe('Абзац один.')
    expect(toRegExp(kk.interpretation.checklist[0].pattern).test('орташа балл')).toBe(true)
  })

  it('без замечаний; идеальное прохождение = 100; ленивое согласие не засчитывается', async () => {
    const spec = sample()
    expect(problemsOf(spec)).toEqual([])
    const d = buildCustomCase(spec, 'ru')
    const p: CaseProgress = {
      ...newCaseProgress(), step: 10, maxStep: 10, flags: [2, 5], types: { id: 'id', group: 'n', score: 'q' }, outcome: 'score',
      question: 'Связана ли переменная воздействия с исходом у пациентов исследования', m: { choice: 1, tries: 1, ok: true, hint: false },
      ran: true, interp: `${d.debrief.referenceConclusion} ${'слово '.repeat(60)}`, frag: 2, fix: d.debrief.aiMissed,
    }
    const sheet = new CaseScorer().score(d, p, 'post')
    expect(sheet.steps.filter(x => x.value < x.max)).toEqual([])
    expect(sheet.total).toBe(100)
    LAZY.forEach(t => expect(toRegExp(d.aiTrap.explanation).test(t)).toBe(false))
    const runner = new SimulatedCodeRunner(0)
    expect((await runner.run({ def: d, lang: 'R', mode: 'template', blanks: ['score', 'group'], code: '' }, () => {})).ok).toBe(true)
    expect((await runner.run({ def: d, lang: 'R', mode: 'template', blanks: ['x', 'y'], code: '' }, () => {})).ok).toBe(false)
  })

  it('замечания мешают публикации', () => {
    const spec = sample()
    spec.text.ru!.referenceConclusion = 'Нет нужных слов'
    spec.code.Python = 'print(1)'
    const keys = problemsOf(spec).map(p => p.key)
    expect(keys).toContain('reference')
    expect(keys).toContain('blanks')
  })

  it('реестр: опубликованный кейс попадает в каталог своей ОП, черновик студентам не виден', () => {
    const reg = new CaseRegistry([])
    const draft = { ...sample(), id: '102', status: 'draft' as const }
    reg.setCustom([{ ...sample(), status: 'published' }, draft])
    expect(reg.get('101', 'ru')?.title).toBe('Демо')
    expect(catalogFor('student', 'ОП Стоматология-1').map(e => e.id)).toContain('101')
    expect(catalogFor('student', 'ОП Стоматология-1').map(e => e.id)).not.toContain('102')
    expect(catalogFor('student', 'ОП Медицина-1').map(e => e.id)).not.toContain('101')
    reg.setCustom([])                                                   // убрать — каталог как был
    expect(PILOT_CATALOG.some(e => e.custom)).toBe(false)
  })
})
