import type { Lang } from '@/api/types'
import { parseCsv, toCsv } from '@/domain/analysis/Dataset'
import type { CaseDefinition, Pattern, VarType } from './CaseDefinition'

/**
 * Кейс из конструктора главного преподавателя (v0.23.0). Хранится на сервере как «описание» (spec) —
 * простые поля, понятные автору, а не регулярные выражения: проверку вывода и ловушки ИИ задают ключевые слова.
 * buildCustomCase превращает описание в обычный CaseDefinition — плеер и подсчёт баллов работают без изменений.
 */
export type CustomProgram = 'med' | 'stom' | 'oz' | 'pharm' | 'spec'
export type CustomStatus = 'draft' | 'published'

/** Тексты одного языка. Ключевые слова — через запятую; совпадение любого засчитывает пункт. */
export interface CustomText {
  title: string
  shortTitle: string
  methods: string
  situation: string            // абзацы через пустую строку
  goal: string
  dataErrors: string[]         // описание каждой ошибки шага 2 (по порядку spec.errors)
  retryHint: string
  allFoundNote: string
  variables: Record<string, string>   // столбец → подпись
  methodQuestion: string
  methodOptions: string[]
  methodRetryHint: string
  methodFailNote: string
  chartTitle: string
  chartLabels: string[]
  checklist: string[]          // 4 пункта рубрики вывода
  checklistKeywords: string[]  // ключевые слова для каждого пункта
  referenceConclusion: string
  fragments: string[]          // 4 фрагмента ответа ИИ
  aiKeywords: string           // слова, по которым видно, что студент нашел ошибку ИИ
  aiFound: string
  aiMissed: string             // объяснение ошибки (должно содержать ключевые слова ловушки)
  typesRepeat: string
  methodSecondTryRepeat: string
  methodFailedRepeat: string
  aiRepeat: string
  tutorQuestions: string       // вопросы репетитору, по одному в строке
}

export interface CustomDataError { row: number; column: string; value: string }

export interface CustomCaseSpec {
  id?: string
  program: CustomProgram
  status: CustomStatus
  sourceLang: Lang
  fileName: string
  csv: string                  // правильные данные (их получает код шага 6)
  errors: CustomDataError[]    // «грязь» шага 2: в строке row (1–15) столбца column показать value
  types: Record<string, VarType>
  accepted: Record<string, VarType[]>
  outcome: string
  methodCorrect: number
  code: { R: string; Python: string }   // пропуски — [[ответ]]
  outputs: { R: string; Python: string }
  chartValues: number[]
  aiWrongIndex: number
  text: Partial<Record<Lang, CustomText>>
}

export const LANGS: Lang[] = ['ru', 'kk', 'en']
export const PREVIEW_ROWS = 15
const BLANK = /\[\[([^\]\n]+?)\]\]/g

export function emptyText(): CustomText {
  return {
    title: '', shortTitle: '', methods: '', situation: '', goal: '', dataErrors: [], retryHint: '', allFoundNote: '',
    variables: {}, methodQuestion: '', methodOptions: ['', '', '', '', ''], methodRetryHint: '', methodFailNote: '',
    chartTitle: '', chartLabels: [], checklist: ['', '', '', ''], checklistKeywords: ['', '', '', ''], referenceConclusion: '',
    fragments: ['', '', '', ''], aiKeywords: '', aiFound: '', aiMissed: '', typesRepeat: '', methodSecondTryRepeat: '',
    methodFailedRepeat: '', aiRepeat: '', tutorQuestions: '',
  }
}

export function emptySpec(program: CustomProgram, sourceLang: Lang): CustomCaseSpec {
  return {
    program, status: 'draft', sourceLang, fileName: 'data.csv', csv: '', errors: [], types: {}, accepted: {}, outcome: '',
    methodCorrect: 0, code: { R: '', Python: '' }, outputs: { R: '', Python: '' }, chartValues: [], aiWrongIndex: 0,
    text: { [sourceLang]: emptyText() },
  }
}

/** Тексты языка; чего нет — берётся из языка написания (перевод ещё не сделан). */
export function textFor(spec: CustomCaseSpec, lang: Lang): CustomText {
  const base = { ...emptyText(), ...spec.text[spec.sourceLang] }
  const own = spec.text[lang]
  if (!own) return base
  const out = { ...base } as Record<string, unknown>
  for (const [k, v] of Object.entries(own)) {
    const empty = v === '' || (Array.isArray(v) && v.every(x => !x)) || (v && typeof v === 'object' && !Array.isArray(v) && !Object.values(v).some(Boolean))
    if (!empty) out[k] = v
  }
  return out as unknown as CustomText
}

/** Данные: столбцы и строки; если в CSV нет столбца id — он добавляется (нужен для отметки строк на шаге 2). */
export function dataOf(spec: CustomCaseSpec): { columns: string[]; rows: Record<string, string>[] } {
  if (!spec.csv.trim()) return { columns: [], rows: [] }
  const ds = parseCsv(spec.csv, spec.fileName)
  if (ds.columns.includes('id')) return { columns: ds.columns, rows: ds.rows }
  return { columns: ['id', ...ds.columns], rows: ds.rows.map((r, i) => ({ id: String(i + 1), ...r })) }
}

/** Пропуски [[ответ]] → [0], [1] … и список ответов. */
export function blanksOf(code: string): { template: string; answers: string[] } {
  const answers: string[] = []
  const template = code.replace(BLANK, (_, a: string) => { answers.push(a.trim()); return `[${answers.length - 1}]` })
  return { template, answers }
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Ключевые слова всех языков → одно регулярное выражение (балл не зависит от языка ответа). */
export function keywordsPattern(lists: string[]): Pattern {
  const words = [...new Set(lists.flatMap(l => l.split(/[,;\n]/)).map(w => w.trim()).filter(w => w.length > 0))]
  return { source: words.length ? `(${words.map(escapeRe).join('|')})` : '(?!)', flags: 'i' }
}

const DISPUTE: Record<Lang, string[]> = {
  ru: ['Шаг 7. Интерпретация', 'Шаг 8. Проверка ИИ', 'Шаг 3. Типы переменных'],
  kk: ['7-қадам. Интерпретация', '8-қадам. ЖИ-ді тексеру', '3-қадам. Айнымалылар түрлері'],
  en: ['Step 7. Interpretation', 'Step 8. AI check', 'Step 3. Variable types'],
}
const CODE_ERRORS: Record<Lang, CaseDefinition['code']['errors']> = {
  ru: { R: 'Ошибка: объект или столбец не найден — проверьте названия переменных.', Python: 'KeyError: столбец не найден — проверьте названия переменных.' },
  kk: { R: 'Қате: нысан немесе баған табылмады — айнымалы атауларын тексеріңіз.', Python: 'KeyError: баған табылмады — айнымалы атауларын тексеріңіз.' },
  en: { R: 'Error: object or column not found — check the variable names.', Python: 'KeyError: column not found — check the variable names.' },
}

export function buildCustomCase(spec: CustomCaseSpec, lang: Lang): CaseDefinition {
  const T = textFor(spec, lang)
  const all = LANGS.map(l => textFor(spec, l))
  const { columns, rows } = dataOf(spec)
  const preview: Record<string, string | number>[] = rows.slice(0, PREVIEW_ROWS).map(r => ({ ...r }))
  const errors: Record<number, string> = {}
  spec.errors.forEach((e, i) => {
    if (e.row >= 1 && e.row <= preview.length && columns.includes(e.column)) {
      preview[e.row - 1][e.column] = e.value
      errors[e.row] = T.dataErrors[i] || `${e.column} = ${e.value}`
    }
  })
  const R = blanksOf(spec.code.R), Py = blanksOf(spec.code.Python)
  const answers = R.answers.length ? R.answers : Py.answers
  const quick = T.tutorQuestions.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 4)
  const tutor: Record<number, string[]> = quick.length ? Object.fromEntries([1, 2, 3, 5, 6, 9, 10].map(n => [n, quick])) : {}
  return {
    id: spec.id ?? 'draft',
    title: T.title,
    shortTitle: T.shortTitle || T.title,
    situation: { paragraphs: T.situation.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean), goal: T.goal },
    data: {
      fileName: spec.fileName, totalRows: rows.length, columns, preview, errors,
      retryHint: T.retryHint, allFoundNote: T.allFoundNote,
      csv: () => toCsv(columns, rows),
    },
    variables: columns.map(c => ({ key: c, label: T.variables[c] || c, expected: spec.types[c] ?? 'q', accepted: spec.accepted[c]?.length ? spec.accepted[c] : undefined })),
    outcome: spec.outcome,
    method: { question: T.methodQuestion, options: T.methodOptions.filter(Boolean), correct: spec.methodCorrect, retryHint: T.methodRetryHint, failNote: T.methodFailNote },
    code: {
      templates: { R: R.template.split('\n'), Python: Py.template.split('\n') },
      blankAnswers: answers,
      freeRequired: answers.map(a => ({ source: escapeRe(a) })),
      outputs: spec.outputs,
      errors: CODE_ERRORS[lang],
      chart: { title: T.chartTitle, bars: spec.chartValues.map((v, i) => [T.chartLabels[i] || '', v] as [string, number]).filter(([l]) => l) },
    },
    interpretation: {
      checklist: T.checklist.map((label, i) => ({ label, pattern: keywordsPattern(all.map(x => x.checklistKeywords[i] ?? '')) })).filter(c => c.label),
    },
    aiTrap: { fragments: T.fragments, wrongIndex: spec.aiWrongIndex, explanation: keywordsPattern(all.map(x => x.aiKeywords)) },
    debrief: {
      referenceConclusion: T.referenceConclusion, typesRepeat: T.typesRepeat, methodSecondTryRepeat: T.methodSecondTryRepeat,
      methodFailedRepeat: T.methodFailedRepeat, aiFound: T.aiFound, aiMissed: T.aiMissed, aiRepeat: T.aiRepeat,
      disputeSteps: DISPUTE[lang],
    },
    tutor: { quick: tutor },
  }
}

/** Что мешает опубликовать кейс: ключ сообщения (builder.problems.*) и параметры. Пусто — можно публиковать. */
export function problemsOf(spec: CustomCaseSpec): { key: string; params?: Record<string, string | number> }[] {
  const out: { key: string; params?: Record<string, string | number> }[] = []
  const T = textFor(spec, spec.sourceLang)
  const { columns, rows } = dataOf(spec)
  if (!T.title.trim()) out.push({ key: 'title' })
  if (!T.situation.trim()) out.push({ key: 'situation' })
  if (!rows.length) out.push({ key: 'csv' })
  if (rows.length && rows.length < PREVIEW_ROWS) out.push({ key: 'fewRows', params: { n: PREVIEW_ROWS } })
  if (spec.errors.length < 1) out.push({ key: 'errors' })
  spec.errors.forEach((e, i) => {
    if (!(e.row >= 1 && e.row <= PREVIEW_ROWS) || !columns.includes(e.column) || e.value === '') out.push({ key: 'errorRow', params: { n: i + 1 } })
  })
  if (new Set(spec.errors.map(e => e.row)).size !== spec.errors.length) out.push({ key: 'errorDup' })
  if (columns.some(c => !spec.types[c])) out.push({ key: 'types' })
  if (!columns.includes(spec.outcome)) out.push({ key: 'outcome' })
  if (T.methodOptions.filter(Boolean).length < 2 || !T.methodOptions[spec.methodCorrect]) out.push({ key: 'method' })
  for (const L of ['R', 'Python'] as const) {
    const b = blanksOf(spec.code[L])
    if (!spec.code[L].trim()) out.push({ key: 'code', params: { lang: L } })
    else if (b.answers.length < 1) out.push({ key: 'blanks', params: { lang: L } })
    else if (!spec.outputs[L].trim()) out.push({ key: 'output', params: { lang: L } })
  }
  const r = blanksOf(spec.code.R).answers.join('|'), p = blanksOf(spec.code.Python).answers.join('|')
  if (r && p && r !== p) out.push({ key: 'blanksDiffer' })
  const def = buildCustomCase(spec, spec.sourceLang)
  if (def.interpretation.checklist.length < 4) out.push({ key: 'checklist' })   // рубрика: 4 пункта × 5 + 5 за объем
  def.interpretation.checklist.forEach((c, i) => {
    if (!new RegExp(c.pattern.source, c.pattern.flags).test(T.referenceConclusion)) out.push({ key: 'reference', params: { n: i + 1 } })
  })
  if (T.fragments.filter(Boolean).length < 4) out.push({ key: 'fragments' })
  const trap = new RegExp(def.aiTrap.explanation.source, def.aiTrap.explanation.flags)
  if (!trap.test(T.aiMissed)) out.push({ key: 'aiMissed' })
  if (LAZY.some(t => trap.test(t))) out.push({ key: 'aiLazy' })
  return out
}

/** «Ленивое согласие» не должно засчитываться как найденная ошибка ИИ. */
export const LAZY = ['Я согласен с ИИ, здесь все верно и хорошо написано.', 'Мен ЖИ-мен келісемін, бәрі дұрыс жазылған.', 'I agree with the AI, everything here is correct and well written.']
