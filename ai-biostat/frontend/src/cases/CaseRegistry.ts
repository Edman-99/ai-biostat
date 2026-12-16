import type { CaseDefinition } from '@/domain/cases/CaseDefinition'
import { applyEdits, type AllCaseEdits, type CaseTextEdits } from '@/domain/cases/CaseEdits'
import type { Localized } from '@/core/localized'
import { buildCase01 } from './case01/case01'
import { buildCase04 } from './case04/case04'
import { buildCase11 } from './case11/case11'
import { buildCase12 } from './case12/case12'
import { buildCase13 } from './case13/case13'
import { buildCase21 } from './case21/case21'
import { buildCase22 } from './case22/case22'
import { buildCase23 } from './case23/case23'
import { buildCase24 } from './case24/case24'
import { buildCase25 } from './case25/case25'
import { buildCase26 } from './case26/case26'
import { buildCase51 } from './case51/case51'
import { buildCase41 } from './case41/case41'
import { buildCase42 } from './case42/case42'
import { buildCase43 } from './case43/case43'
import type { Lang } from '@/api/types'
import { buildCustomCase, textFor, type CustomCaseSpec } from '@/domain/cases/CustomCase'

export type CaseLevel = 'basic' | 'advanced'

/** Образовательная программа (ОП) студента — по названию группы «ОП Медицина-1», «ОП Стоматология-2», «ОП ОЗ и МПД-3». */
export type Program = 'med' | 'stom' | 'oz' | 'pharm'
const PROGRAM_PREFIX: [string, Program][] = [['ОП Медицина', 'med'], ['ОП Стоматология', 'stom'], ['ОП ОЗ и МПД', 'oz'], ['ОП Фармация', 'pharm']]
export const programOf = (group: string | null | undefined): Program | null =>
  PROGRAM_PREFIX.find(([p]) => (group ?? '').startsWith(p))?.[1] ?? null

/** Строка каталога пилота: показывается на главной, даже если кейс ещё не наполнен. Казахский — черновик. */
export interface CatalogEntry {
  id: string
  title: Localized
  shortTitle: Localized
  methods: Localized
  level: CaseLevel
  /** ОП, студентам которой кейс показывается (специалистам — все кейсы) */
  program?: Program
  /** кейс из конструктора (v0.23.0); draft — ещё не опубликован (видит только преподаватель) */
  custom?: boolean
  draft?: boolean
}

/** Строка каталога из текстов самого кейса (название — из описания кейса, чтобы не дублировать). */
const entry = (id: string, build: (l: Lang) => CaseDefinition, program: Program, methods: Localized): CatalogEntry => {
  const [ru, kk, en] = (['ru', 'kk', 'en'] as const).map(build)
  return { id, level: 'basic', program, methods,
    title: { ru: ru.title, kk: kk.title, en: en.title }, shortTitle: { ru: ru.shortTitle, kk: kk.shortTitle, en: en.shortTitle } }
}

/** Кейс только для специалистов (папка «Только для специалистов»). */
const specEntry = (id: string, build: (l: Lang) => CaseDefinition, methods: Localized): CatalogEntry =>
  ({ ...entry(id, build, 'oz', methods), program: undefined, level: 'advanced' })

export const PILOT_CATALOG: CatalogEntry[] = [
  {
    id: '1', level: 'basic', program: 'oz',
    title: { ru: 'Вспышка кори на учебной территории: оценка 7-1-7', kk: 'Оқу аумағындағы қызылша өршуі: 7-1-7 бағалауы', en: 'Measles outbreak in a training territory: 7-1-7 assessment' },
    shortTitle: { ru: 'Вспышка кори', kk: 'Қызылша өршуі', en: 'Measles outbreak' },
    methods: { ru: 'Доли, 95% ДИ, Мак-Немар', kk: 'Үлестер, 95% СА, Мак-Немар', en: 'Proportions, 95% CI, McNemar' },
  },
  {
    id: '21', level: 'basic', program: 'oz',
    title: { ru: 'ВИЧ-инфекция и занятость: подавление вирусной нагрузки', kk: 'АИТВ-инфекциясы және жұмыспен қамту: вирустық жүктеменің басылуы', en: 'HIV infection and employment: viral load suppression' },
    shortTitle: { ru: 'ВИЧ-инфекция и занятость', kk: 'АИТВ-инфекциясы және жұмыспен қамту', en: 'HIV and employment' },
    methods: { ru: 'χ²-критерий', kk: 'χ²-критерий', en: 'χ² test' },
  },
  {
    id: '23', level: 'basic', program: 'oz',
    title: { ru: 'Пропуск приема АРТ и вирусная супрессия', kk: 'АРТ қабылдауды өткізіп алу және вирустық супрессия', en: 'Missed ART doses and viral suppression' },
    shortTitle: { ru: 'Пропуск приема АРТ', kk: 'АРТ қабылдауды өткізіп алу', en: 'Missed ART doses' },
    methods: { ru: 'Сравнение двух долей', kk: 'Екі үлесті салыстыру', en: 'Comparing two proportions' },
  },
  {
    id: '4', level: 'basic', program: 'oz',
    title: { ru: 'Неонатальный сепсис: случай-контроль', kk: 'Неонаталдық сепсис: жағдай-бақылау', en: 'Neonatal sepsis: case-control' },
    shortTitle: { ru: 'Неонатальный сепсис', kk: 'Неонаталдық сепсис', en: 'Neonatal sepsis' },
    methods: { ru: 'χ², отношение шансов', kk: 'χ², мүмкіндіктер қатынасы', en: 'χ², odds ratio' },
  },
  // ОП Медицина (вымышленные кейсы Claude, 26.11.2026 — нужна экспертиза)
  entry('11', buildCase11, 'med', { ru: 't-критерий, разность средних', kk: 't-критерий, орташалар айырмасы', en: 't-test, difference in means' }),
  entry('12', buildCase12, 'med', { ru: 'Корреляция, линейная регрессия', kk: 'Корреляция, сызықтық регрессия', en: 'Correlation, linear regression' }),
  entry('13', buildCase13, 'med', { ru: 'Чувствительность, специфичность', kk: 'Сезімталдық, ерекшелік', en: 'Sensitivity, specificity' }),
  // ОП Фармация (вымышленный кейс Claude, 14.12.2026 — нужна экспертиза)
  entry('51', buildCase51, 'pharm', { ru: 'Дисперсионный анализ (ANOVA), тест Тьюки', kk: 'Дисперсиялық талдау (ANOVA), Тьюки тесті', en: 'One-way ANOVA, Tukey test' }),
  // ОП Стоматология
  entry('41', buildCase41, 'stom', { ru: 'Критерий Манна–Уитни', kk: 'Манн–Уитни критерийі', en: 'Mann–Whitney test' }),
  entry('42', buildCase42, 'stom', { ru: 'Парный t-критерий', kk: 'Жұптық t-критерий', en: 'Paired t-test' }),
  entry('43', buildCase43, 'stom', { ru: 'χ², отношение шансов', kk: 'χ², мүмкіндіктер қатынасы', en: 'χ², odds ratio' }),
  {
    id: '22', level: 'advanced',
    title: { ru: 'Стадия ВИЧ-инфекции и вирусная супрессия', kk: 'АИТВ-инфекциясының сатысы және вирустық супрессия', en: 'HIV stage and viral suppression' },
    shortTitle: { ru: 'Стадия ВИЧ и супрессия', kk: 'АИТВ сатысы және супрессия', en: 'HIV stage and suppression' },
    methods: { ru: 'Регрессия Пуассона', kk: 'Пуассон регрессиясы', en: 'Poisson regression' },
  },
  // Только специалисты (вымышленные кейсы Claude, 14.12.2026, по просьбе автора — нужна экспертиза)
  specEntry('24', buildCase24, { ru: 'Относительный риск, эффективность вакцины', kk: 'Салыстырмалы тәуекел, вакцина тиімділігі', en: 'Relative risk, vaccine effectiveness' }),
  specEntry('25', buildCase25, { ru: 'Критерий Мак-Немара', kk: 'Мак-Немар критерийі', en: 'McNemar test' }),
  specEntry('26', buildCase26, { ru: 'Логистическая регрессия, скорректированное ОШ', kk: 'Логистикалық регрессия, түзетілген МҚ', en: 'Logistic regression, adjusted OR' }),
]

export const catalogEntry = (id: string) => PILOT_CATALOG.find(e => e.id === id)

/** Папки для преподавателя («Все кейсы», «Редактор кейсов»): три ОП и дополнительные кейсы специалистов. */
export type CaseFolder = Program | 'spec'
export const CASE_FOLDERS: { key: CaseFolder; match: (e: CatalogEntry) => boolean }[] = [
  { key: 'med', match: e => e.program === 'med' },
  { key: 'stom', match: e => e.program === 'stom' },
  { key: 'oz', match: e => e.program === 'oz' },
  { key: 'pharm', match: e => e.program === 'pharm' },
  { key: 'spec', match: e => e.level === 'advanced' },
]
export const folderOf = (id: string): CaseFolder | null => {
  const e = catalogEntry(id)
  return e ? CASE_FOLDERS.find(f => f.match(e))?.key ?? null : null
}

/**
 * Номер кейса для показа: 1, 2, 3… внутри своей папки ОП (решение автора 26.11.2026). Внутренние id (1, 4, 11, 41…)
 * остаются в базе, прогрессе и выгрузках CSV — по ним сохранены ответы, менять их нельзя.
 */
export const caseNo = (id: string): number => {
  const folder = CASE_FOLDERS.find(f => f.key === folderOf(id))
  const i = folder ? PILOT_CATALOG.filter(folder.match).findIndex(e => e.id === id) : -1
  return i >= 0 ? i + 1 : Number(id)
}

/**
 * Решение автора 26.11.2026: каждая ОП получает только свои кейсы — ОЗ и МПД: 1, 4, 21, 23; Медицина: 11, 12, 13;
 * Стоматология: 41, 42, 43. Специалистам — все кейсы. Студент без ОП (тестовая группа) видит все базовые.
 */
/**
 * Набор специалистов на пилот (решение автора 14.12.2026): 5 базовых, как было изначально (ОЗ и МПД 1, 21, 23, 4 +
 * стадия ВИЧ 22), Медицина Кейс 2 (12) и 3 новых (24 вакцинация, 25 гигиена рук, 26 СИЗ). Опубликованные кейсы
 * конструктора тоже видны. Остальные кейсы ОП (11, 13, 41–43) специалистам скрыты.
 */
export const SPECIALIST_PILOT = ['1', '21', '23', '4', '22', '12', '24', '25', '26']
export const catalogFor = (role: string | undefined, group?: string | null): CatalogEntry[] => {
  if (role === 'specialist') return PILOT_CATALOG.filter(e => !e.draft && (e.custom || SPECIALIST_PILOT.includes(e.id)))
  const program = programOf(group)
  const basic = PILOT_CATALOG.filter(e => e.level === 'basic' && !e.draft)
  return program ? basic.filter(e => e.program === program) : basic
}

/** Кейс на нужном языке. Баллы от языка не зависят (шаблоны проверки общие), поэтому для подсчёта годится любой. */
export interface CaseSource {
  id: string
  build: (lang: Lang) => CaseDefinition
}

/** Наполненные кейсы. Новый кейс = новый файл описания + одна строка здесь. */
export class CaseRegistry {
  private sources = new Map<string, CaseSource>()
  private originals = new Map<string, CaseDefinition>()
  private cache = new Map<string, CaseDefinition>()
  private edits: AllCaseEdits = {}

  constructor(sources: CaseSource[]) { sources.forEach(s => this.sources.set(s.id, s)) }

  /** Кейс на языке lang с правками преподавателя (редактор кейсов). */
  get(id: string, lang: Lang = 'ru'): CaseDefinition | undefined {
    const key = `${id}|${lang}`
    if (!this.cache.has(key)) {
      const base = this.original(id, lang)
      if (!base) return undefined
      this.cache.set(key, applyEdits(base, this.edits[id]?.[lang]))
    }
    return this.cache.get(key)
  }

  /** Исходный кейс из кода, без правок (для редактора: «вернуть исходный текст»). */
  original(id: string, lang: Lang = 'ru'): CaseDefinition | undefined {
    const src = this.sources.get(id)
    if (!src) return undefined
    const key = `${id}|${lang}`
    if (!this.originals.has(key)) this.originals.set(key, src.build(lang))
    return this.originals.get(key)
  }

  setEdits(edits: AllCaseEdits) { this.edits = edits; this.cache.clear() }

  /**
   * Кейсы из конструктора: заменяют прежние (после сохранения/публикации). Добавляются в реестр и в конец каталога
   * своей ОП, поэтому первый кейс ОП (открывающий остальные) остаётся прежним.
   */
  setCustom(specs: CustomCaseSpec[]) {
    const old = PILOT_CATALOG.filter(e => e.custom).map(e => e.id)
    old.forEach(id => this.sources.delete(id))
    for (let i = PILOT_CATALOG.length - 1; i >= 0; i--) if (PILOT_CATALOG[i].custom) PILOT_CATALOG.splice(i, 1)
    specs.filter(s => s.id).forEach(spec => {
      const id = spec.id!
      this.sources.set(id, { id, build: lang => buildCustomCase(spec, lang) })
      const [ru, kk, en] = (['ru', 'kk', 'en'] as const).map(l => textFor(spec, l))
      PILOT_CATALOG.push({
        id, custom: true, draft: spec.status !== 'published',
        level: spec.program === 'spec' ? 'advanced' : 'basic', program: spec.program === 'spec' ? undefined : spec.program,
        title: { ru: ru.title, kk: kk.title, en: en.title }, shortTitle: { ru: ru.shortTitle || ru.title, kk: kk.shortTitle || kk.title, en: en.shortTitle || en.title },
        methods: { ru: ru.methods, kk: kk.methods, en: en.methods },
      })
    })
    this.originals.clear(); this.cache.clear()
  }
  editsFor(id: string, lang: Lang): CaseTextEdits { return { ...(this.edits[id]?.[lang] ?? {}) } }
  has(id: string): boolean { return this.sources.has(id) }
  ids(): string[] { return [...this.sources.keys()] }
}

export const defaultCaseRegistry = () => new CaseRegistry([
  { id: '1', build: buildCase01 },
  { id: '4', build: buildCase04 },
  { id: '21', build: buildCase21 },
  { id: '22', build: buildCase22 },
  { id: '23', build: buildCase23 },
  { id: '24', build: buildCase24 },
  { id: '25', build: buildCase25 },
  { id: '26', build: buildCase26 },
  { id: '51', build: buildCase51 },
  { id: '11', build: buildCase11 },
  { id: '12', build: buildCase12 },
  { id: '13', build: buildCase13 },
  { id: '41', build: buildCase41 },
  { id: '42', build: buildCase42 },
  { id: '43', build: buildCase43 },
])
