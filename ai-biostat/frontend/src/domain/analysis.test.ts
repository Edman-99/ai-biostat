import { describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseCsv, toCsv, type Dataset } from './analysis/Dataset'
import { chartFor, histogram, kaplanMeier, normQuantile } from './analysis/ChartData'
import { coefName, conclude, splitFacts, withFacts } from './analysis/Conclusion'
import ru from '@/i18n/locales/ru.json'
import kk from '@/i18n/locales/kk.json'
import en from '@/i18n/locales/en.json'
import { article, articleDescribe } from './analysis/Article'
import { checkChoice, defaultEvent, levelsOf, METHODS, numericChecker, storedNumberChecker, type Vars } from './analysis/Methods'

/** Небольшой набор со всеми типами столбцов (кириллица в названиях — как бывает у студентов). */
const csv = ['id,группа,sex,age,sbp_before,sbp_after,курит,болезнь,test,region,months',
  ...Array.from({ length: 60 }, (_, i) => [
    i + 1, i % 2 ? 'A' : 'B', i % 3 ? 'М' : 'Ж', 30 + (i * 7) % 40, 140 + (i * 11) % 30, 130 + (i * 13) % 30,
    (i % 4 === 0 || i % 5 === 1) ? 'да' : 'нет', (i % 3 === 0 || i % 7 === 0) ? 1 : 0, (i % 3 === 0 || i % 8 === 0) ? 1 : 0, ['A', 'B', 'C'][i % 3], 1 + (i * 17) % 36,
  ].join(','))].join('\n')
const ds = parseCsv(csv, 'demo.csv')
const isNum = numericChecker(ds)
const isStoredNumber = storedNumberChecker(ds)

const CHOICE: Record<string, Vars['cols']> = {
  describe: { y: 'age' }, normality: { y: 'age' },
  histogram: { y: 'age' }, boxplot: { y: 'age', g: 'region' }, barchart: { y: 'region' }, scatter: { x: 'age', y: 'sbp_before' }, qqplot: { y: 'age' },
  ttest: { y: 'age', g: 'группа' }, paired: { a: 'sbp_before', b: 'sbp_after' }, mannwhitney: { y: 'age', g: 'группа' },
  wilcoxon: { a: 'sbp_before', b: 'sbp_after' }, anova: { y: 'age', g: 'region' }, kruskal: { y: 'age', g: 'region' },
  chisq: { a: 'курит', b: 'region' }, fisher: { a: 'курит', b: 'болезнь' }, mcnemar: { a: 'test', b: 'болезнь' },
  proportion: { y: 'болезнь' }, twoprops: { y: 'болезнь', g: 'группа' },
  pearson: { x: 'age', y: 'sbp_before' }, spearman: { x: 'age', y: 'sbp_before' },
  linreg: { y: 'sbp_before', xs: ['age', 'sex'] }, logreg: { y: 'болезнь', xs: ['age', 'курит'] },
  orrr: { exp: 'курит', out: 'болезнь' }, diagnostic: { test: 'test', ref: 'болезнь' },
  km: { time: 'months', status: 'болезнь' }, logrank: { time: 'months', status: 'болезнь', g: 'группа' },
  cox: { time: 'months', status: 'болезнь', xs: ['age', 'курит'] },
}
const varsFor = (key: string): Vars => {
  const cols = CHOICE[key]
  const event: Record<string, string> = {}
  Object.entries(cols).forEach(([role, col]) => { if (typeof col === 'string') event[role] = defaultEvent(levelsOf(ds, col)) })
  return { cols, event, isNum, isStoredNumber }
}

describe('модуль анализа: статистические методы', () => {
  it('у каждого метода есть пример выбора, и он проходит проверку', () => {
    expect(Object.keys(CHOICE).sort()).toEqual(METHODS.map(m => m.key).sort())
    METHODS.forEach(m => expect(checkChoice(m, ds, varsFor(m.key)), m.key).toBeNull())
  })

  it('неподходящие переменные отклоняются с понятной причиной', () => {
    const t = METHODS.find(m => m.key === 'ttest')!
    expect(checkChoice(t, ds, { cols: { y: 'sex', g: 'группа' }, event: {}, isNum })?.key).toBe('notNumeric')
    expect(checkChoice(t, ds, { cols: { y: 'age', g: 'region' }, event: {}, isNum })?.key).toBe('levels')
    expect(checkChoice(t, ds, { cols: { y: 'age' }, event: {}, isNum })?.key).toBe('choose')
    const p = METHODS.find(m => m.key === 'pearson')!
    expect(checkChoice(p, ds, { cols: { x: 'age', y: 'age' }, event: {}, isNum })?.key).toBe('same')
  })

  it('событие по умолчанию: 1 / да, иначе последнее значение', () => {
    expect(defaultEvent(['0', '1'])).toBe('1')
    expect(defaultEvent(['да', 'нет'])).toBe('да')
    expect(defaultEvent(['A', 'B'])).toBe('B')
    // v0.46.0: «Есть/Нет», «Положительный/Отрицательный», казахские — событие не «Нет»
    expect(defaultEvent(['Есть', 'Нет'])).toBe('Есть')
    expect(defaultEvent(['Отрицательный', 'Положительный'])).toBe('Положительный')
    expect(defaultEvent(['Бар', 'Жоқ'])).toBe('Бар')
    expect(defaultEvent(['No', 'Yes'])).toBe('Yes')
  })

  it('код читает data.csv, обращается к столбцам по имени, событие — с нужным типом', () => {
    const c = METHODS.find(m => m.key === 'orrr')!.build(varsFor('orrr'))
    expect(c.r).toContain('read.csv("data.csv"')
    expect(c.python).toContain('d2["курит"] == "да"')
    expect(c.python).toContain('d2["болезнь"] == 1')
    expect(METHODS.find(m => m.key === 'ttest')!.build(varsFor('ttest')).r).toContain('`age` ~ `группа`')
  })
})

/** AIB_ANALYSIS=<папка> npx vitest run analysis — код всех методов и data.csv для проверки настоящим Python/R. */
describe('графики модуля анализа', () => {
  it('гистограмма: все наблюдения попали в интервалы, интервалы идут подряд', () => {
    const bins = histogram([1, 2, 2, 3, 3, 3, 4, 10])
    expect(bins.reduce((s, b) => s + b.n, 0)).toBe(8)
    bins.slice(1).forEach((b, i) => expect(b.from).toBeCloseTo(bins[i].to))
  })
  it('квантиль нормального распределения', () => {
    expect(normQuantile(0.5)).toBeCloseTo(0, 6)
    expect(normQuantile(0.975)).toBeCloseTo(1.959964, 4)
    expect(normQuantile(0.01)).toBeCloseTo(-2.326348, 4)
  })
  it('для методов — свой график', () => {
    expect(chartFor('ttest', ds, { y: 'age', g: 'группа' }, isNum)?.kind).toBe('box')
    // парные критерии: два ящика «до» и «после», а не диаграмма рассеяния
    for (const m of ['paired', 'wilcoxon']) {
      const p = chartFor(m, ds, { a: 'sbp_before', b: 'sbp_after' }, isNum)
      expect(p?.kind === 'box' && p.boxes.map(b => b.group)).toEqual(['sbp_before', 'sbp_after'])
    }
    expect(chartFor('pearson', ds, { x: 'age', y: 'sbp_before' }, isNum)?.kind).toBe('scatter')
    expect(chartFor('describe', ds, { y: 'region' }, isNum)?.kind).toBe('bar')
    expect(chartFor('qqplot', ds, { y: 'age' }, isNum)?.kind).toBe('qq')
    // v0.45.1: у таблиц сопряженности — «столбики 100%», доли в строке дают 100
    const st = chartFor('chisq', ds, { a: 'курит', b: 'region' }, isNum)
    expect(st?.kind).toBe('stack')
    if (st?.kind === 'stack') for (const r of st.rows) expect(r.parts.reduce((x, p) => x + p.pct, 0)).toBeCloseTo(100)
    for (const m of ['fisher', 'mcnemar']) expect(chartFor(m, ds, { a: 'курит', b: 'region' }, isNum)?.kind).toBe('stack')
    expect(chartFor('twoprops', ds, { y: 'курит', g: 'region' }, isNum)?.kind).toBe('stack')
    expect(chartFor('orrr', ds, { exp: 'курит', out: 'region' }, isNum)?.kind).toBe('stack')
    expect(chartFor('diagnostic', ds, { test: 'курит', ref: 'region' }, isNum)?.kind).toBe('stack')
    expect(chartFor('logreg', ds, { y: 'курит', xs: ['age'] }, isNum)?.kind).toBe('box')
    expect(chartFor('logreg', ds, { y: 'курит', xs: ['region'] }, isNum)?.kind).toBe('stack')
    const cox = chartFor('cox', ds, { time: 'months', status: 'болезнь', xs: ['age', 'группа'] }, isNum, { status: '1' })
    expect(cox?.kind === 'km' && cox.curves.map(c => c.label)).toEqual(['A', 'B'])
    const box = chartFor('boxplot', ds, { y: 'age', g: 'region' }, isNum)
    expect(box?.kind === 'box' && box.boxes.map(b => b.group)).toEqual(['A', 'B', 'C'])
    const km = chartFor('logrank', ds, { time: 'months', status: 'болезнь', g: 'группа' }, isNum, { status: '1' })
    expect(km?.kind === 'km' && km.curves.map(c => c.label)).toEqual(['A', 'B'])
  })
  it('Каплан–Мейер: S(t) как в survfit (учебный пример)', () => {
    // время 1, 2+, 3, 3, 4+, 5: S = 5/6; 5/6·(1 − 2/4) = 0,4167; 0,4167·(1 − 1/1) = 0
    const c = kaplanMeier('', [1, 2, 3, 3, 4, 5].map((t, i) => ({ t, e: ![1, 4].includes(i) })))
    expect(c.steps.map(p => p.x)).toEqual([0, 1, 3, 5])
    expect(c.steps[2].y).toBeCloseTo(5 / 12, 6)
    expect(c.steps[3].y).toBe(0)
    expect(c.censored.map(p => p.x)).toEqual([2, 4])
    expect(c.events).toBe(4)
  })
})

describe.runIf(!!process.env.AIB_ANALYSIS)('выгрузка кода методов', () => {
  it('пишет файлы', () => {
    const dir = process.env.AIB_ANALYSIS!
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'data.csv'), toCsv(ds.columns, ds.rows))
    METHODS.forEach(m => {
      const c = withFacts(m.key, m.build(varsFor(m.key)), varsFor(m.key))
      writeFileSync(join(dir, `${m.key}.py`), c.python)
      writeFileSync(join(dir, `${m.key}.R`), c.r)
    })
  })
})

/** t() без i18next: подстановка {{…}} из словаря; неизвестный ключ или пустой параметр — ошибка. */
const tr = (dict: unknown) => (key: string, params: Record<string, unknown> = {}) => {
  const s = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], dict)
  if (typeof s !== 'string') throw new Error(`нет ключа ${key}`)
  return s.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (params[k] === undefined) throw new Error(`${key}: нет {{${k}}}`); return String(params[k]) })
}

describe('готовый вывод', () => {
  it('служебные строки не видны, числа попадают в вывод (пример автора: до/после 4 недель)', () => {
    const { output, facts } = splitFacts('Paired t-test\n@@ma=151.5\n@@mb=138.9\n@@lo=11.523\n@@hi=13.677\n@@t=26.465\n@@df=9\n@@p=7.587e-10\n')
    expect(output).toBe('Paired t-test')
    const text = conclude('paired', facts, ds, varsFor('paired'), tr(ru), 'ru').join(' ')
    expect(text).toContain('ниже в среднем на 12,6 (95% ДИ от 11,52 до 13,68)')
    expect(text).toContain('t(9) = 26,46; p < 0,001')
  })
  it('незначимый результат не называется доказательством отсутствия различий', () => {
    const { facts } = splitFacts('@@la=A\n@@lb=B\n@@ma=5\n@@mb=5.1\n@@lo=-1\n@@hi=0.8\n@@t=-0.2\n@@df=58\n@@p=0.84')
    expect(conclude('ttest', facts, ds, varsFor('ttest'), tr(ru), 'ru').join(' ')).toContain('не доказывает')
  })
  it('нет чисел — нет вывода', () => {
    METHODS.forEach(m => expect(conclude(m.key, { num: {}, str: {}, rows: [] }, ds, varsFor(m.key), tr(ru), 'ru'), m.key).toEqual([]))
  })
  it('имена коэффициентов R и Python', () => {
    expect(coefName('sexМ', ['age', 'sex'])).toEqual({ col: 'sex', level: 'М' })
    expect(coefName('C(Q("sex"))[T.М]', ['age', 'sex'])).toEqual({ col: 'sex', level: 'М' })
    expect(coefName('Q("age")', ['age', 'sex'])).toEqual({ col: 'age', level: '' })
    expect(coefName('(Intercept)', ['age'])).toBeNull()
  })
})

/** AIB_OUT=<папка с выводами *.out> — собрать выводы по настоящим результатам R/Python на трёх языках. */
describe.runIf(!!process.env.AIB_OUT)('выводы по настоящим результатам', () => {
  it('пишет файл', () => {
    const dir = process.env.AIB_OUT!
    const lines: string[] = []
    for (const ext of ['py', 'R']) for (const m of METHODS) {
      const f = join(dir, `${m.key}.${ext}.out`)
      if (!existsSync(f)) continue
      const { facts } = splitFacts(readFileSync(f, 'utf8'))
      for (const [lang, dict] of [['ru', ru], ['kk', kk], ['en', en]] as const) {
        const c = conclude(m.key, facts, ds, varsFor(m.key), tr(dict), lang)
        lines.push(`[${ext}] ${m.key} ${lang}: ${c.join(' | ') || '— ПУСТО'}`)
      }
    }
    writeFileSync(join(dir, 'conclusions.txt'), lines.join('\n'))
  })
})

describe('«Для статьи» (v0.46.0)', () => {
  const tt = (k: string, p: Record<string, unknown> = {}) => `${k}|${Object.entries(p).map(([a, b]) => `${a}=${b}`).join('|')}`
  const ds: Dataset = { name: 'x.csv', delimiter: ',', columns: ['y', 'g'], rows: [
    { y: '10', g: 'A' }, { y: '12', g: 'A' }, { y: '14', g: 'A' }, { y: '20', g: 'B' }, { y: '22', g: 'B' }, { y: '24', g: 'B' }] }
  const v: Vars = { cols: { y: 'y', g: 'g' }, event: {}, isNum: c => c === 'y', isStoredNumber: () => false }
  it('t-критерий: M ± SD и n по группам, ДИ с одинаковым числом знаков, p', () => {
    const f = { num: { ma: 12, mb: 22, lo: -13.2, hi: -6.8, t: -6.12, df: 4, p: 0.0036 }, str: { la: 'A', lb: 'B' }, rows: [] }
    const s = article('ttest', f, ds, v, tt, 'ru')
    expect(s).toContain('va=12,00 ± 2,00'); expect(s).toContain('na=3'); expect(s).toContain('vb=22,00 ± 2,00')
    expect(s).toContain('sig=analysis.art.sigYes'); expect(s).toContain('t(4) = −6,12'); expect(s).toContain('p = 0,004')
    expect(s).toContain('−13,20'); expect(s).toContain('−6,80')
  })
  it('Манн–Уитни: Me [Q1; Q3]', () => {
    const f = { num: { ma: 12, mb: 22, p: 0.08 }, str: { la: 'A', lb: 'B' }, rows: [] }
    const s = article('mannwhitney', f, ds, v, tt, 'ru')
    expect(s).toContain('va=12,00 [11,00; 13,00]'); expect(s).toContain('sig=analysis.art.sigNo')
  })
  it('без p — пусто (блок не показываем)', () => {
    expect(article('ttest', { num: {}, str: {}, rows: [] }, ds, v, tt, 'ru')).toBe('')
  })
  it('описательная: M ± SD и Me [Q1; Q3]', () => {
    const s = articleDescribe('describe', ds, { y: 'y' }, c => c === 'y', tt, 'en')
    expect(s).toContain('n=6'); expect(s).toContain('msd=17.00 ± 5.76'); expect(s).toContain('miqr=17.00 [12.50; 21.50]')
  })
})
