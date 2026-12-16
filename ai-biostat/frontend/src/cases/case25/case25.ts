import type { Lang } from '@/api/types'
import type { CaseDefinition, Pattern } from '@/domain/cases/CaseDefinition'
import { rng, shuffledUnits } from '../shared/synthetic'
import { toCsv } from '@/domain/analysis/Dataset'

/**
 * Кейс 25 (специалисты). Гигиена рук до и после обучения у одних и тех же 150 сотрудников: парные бинарные данные,
 * критерий Мак-Немара. Вымышленный кейс (Claude, 14.12.2026, по просьбе автора) — нужна экспертиза.
 * Таблица hh_before × hh_after: (1,1) 50, (1,0) 10, (0,1) 45, (0,0) 45. Соблюдение 40,0% → 63,3%;
 * χ² Мак-Немара с поправкой = 21,02, p ≈ 4,5e-06 (вывод R/Python — см. OUTPUTS).
 */
const LABELS: Record<Lang, { prof: [string, string]; dept: [string, string, string] }> = {
  ru: { prof: ['врач', 'медсестра'], dept: ['хирургия', 'терапия', 'ОРИТ'] },
  kk: { prof: ['дәрігер', 'мейіргер'], dept: ['хирургия', 'терапия', 'АРИБ'] },
  en: { prof: ['doctor', 'nurse'], dept: ['surgery', 'internal medicine', 'ICU'] },
}

export function generateCase25Rows(lang: Lang = 'ru', dirty = true) {
  const R = rng(2525)
  const L = LABELS[lang]
  const units = shuffledUnits<[number, number]>(R, [[[1, 1], 50], [[1, 0], 10], [[0, 1], 45], [[0, 0], 45]])
  const rows: Record<string, string | number>[] = units.map(([before, after], i) => ({
    id: i + 1,
    profession: L.prof[R() < 0.35 ? 0 : 1],
    department: L.dept[Math.floor(R() * 3)],
    hh_before: before,
    hh_after: after,
  }))
  if (!dirty) return rows
  // «грязь» для шага 2
  rows[3].hh_after = 3
  rows[7].department = ''
  rows[12].id = 12
  return rows
}

const PATTERNS = {
  shares: { source: '(40[,.]?0?\\s?%|63[,.]3|0[,.]40|0[,.]63|доля|доли|үлес|proportion)', flags: 'i' },
  test: { source: '(мак-?немар|mcnemar|21[,.]0|χ²|chi)', flags: 'i' },
  discordant: { source: '(\\b45\\b|\\b10\\b|несогласован|дискордант|discordant|сәйкес келмейтін|ухудш|нашарла|worse)', flags: 'i' },
  limitation: { source: '(контрольн|control|без контрол|бақылау тобы|хоторн|hawthorne|наблюдател|бақылаушы|observer|огранич|шектеу|limit|причин|себеп|caus)', flags: 'i' },
  aiTrap: { source: '(\\b10\\b|ухудш|снизил|не у всех|не все|нашарла|төмендеді|бәрінде емес|not all|not every|worse|decreas|dropped)', flags: 'i' },
} satisfies Record<string, Pattern>

interface Text {
  title: string
  shortTitle: string
  situation: CaseDefinition['situation']
  dataErrors: Record<number, string>
  retryHint: string
  allFoundNote: string
  variables: Record<'id' | 'profession' | 'department' | 'hh_before' | 'hh_after', string>
  method: Omit<CaseDefinition['method'], 'correct'>
  errors: CaseDefinition['code']['errors']
  chartTitle: string
  groups: [string, string]
  checklist: [string, string, string, string]
  fragments: string[]
  debrief: CaseDefinition['debrief']
  tutor: CaseDefinition['tutor']['quick']
}

const TEXT: Record<Lang, Text> = {
  ru: {
    title: 'Гигиена рук до и после обучения персонала',
    shortTitle: 'Гигиена рук',
    situation: {
      paragraphs: [
        'Вы — специалист по инфекционному контролю больницы Учебной территории. В отделениях провели обучение гигиене рук по пяти моментам ВОЗ. Нужно оценить, изменилось ли соблюдение гигиены рук после обучения, — для отчета комиссии по инфекционному контролю.',
        'Одни и те же **150** сотрудников наблюдали до обучения и через месяц после него. Для каждого отмечено, соблюдал ли он гигиену рук во всех наблюдаемых моментах (1 — да, 0 — нет). Измерения парные: «до» и «после» относятся к одному человеку. Контрольной группы без обучения не было.',
      ],
      goal: 'Что вы будете уметь после кейса: распознавать парные бинарные данные, применять критерий Мак-Немара, читать несогласованные пары и называть ограничения дизайна «до/после» без контрольной группы.',
    },
    dataErrors: {
      4: 'Соблюдение «после» = 3 — допустимы только 1 и 0',
      8: 'Пропущено отделение — пустое значение',
      13: 'Номер сотрудника 12 повторяется (дубликат идентификатора)',
    },
    retryHint: 'Проверьте допустимые значения бинарных переменных, пустые ячейки и уникальность номеров сотрудников.',
    allFoundNote: 'Все три проблемы найдены. В анализе значения исправлены по листам наблюдения; на итог они не влияют.',
    variables: {
      id: 'Номер сотрудника', profession: 'Должность', department: 'Отделение',
      hh_before: 'Соблюдение гигиены рук до обучения (1 — да, 0 — нет)', hh_after: 'Соблюдение гигиены рук после обучения (1 — да, 0 — нет)',
    },
    method: {
      question: 'Нужно проверить, изменилась ли доля сотрудников, соблюдающих гигиену рук, после обучения. Одни и те же люди наблюдались дважды, исход бинарный. Какой метод подходит?',
      options: ['χ²-критерий Пирсона для двух независимых групп', 'Критерий Мак-Немара для парных бинарных данных', 'Парный t-критерий', 'Критерий Манна–Уитни', 'Логистическая регрессия без учета парности'],
      retryHint: 'Подумайте: «до» и «после» — это одни и те же люди, а исход — да/нет. Какой критерий учитывает парность для бинарного исхода?',
      failNote: 'Обе попытки использованы. Направление: для парных бинарных данных (один человек — два измерения) применяют критерий Мак-Немара; он сравнивает несогласованные пары. Метод отмечен в дебрифинге как зона роста.',
    },
    errors: {
      R: 'Error in mcnemar.test(tab): таблица должна быть 2×2 — проверьте названия столбцов.',
      Python: 'KeyError: столбец не найден в таблице.',
    },
    chartTitle: 'Доля сотрудников, соблюдающих гигиену рук',
    groups: ['До обучения', 'После обучения'],
    checklist: ['Доли соблюдения до и после', 'Критерий Мак-Немара: статистика и p', 'Несогласованные пары: 45 улучшились, 10 ухудшились', 'Ограничения: нет контрольной группы, эффект наблюдателя'],
    fragments: [
      'Соблюдение гигиены рук выросло с 40,0% (60 из 150) до 63,3% (95 из 150).',
      'Критерий Мак-Немара: χ² = 21,0; p < 0,001 — изменение статистически значимо.',
      'Следовательно, обучение повысило соблюдение гигиены рук у всех сотрудников без исключения.',
      'Без контрольной группы часть прироста может объясняться эффектом наблюдателя (Хоторна).',
    ],
    debrief: {
      referenceConclusion: 'Эталонный вывод: доля сотрудников, соблюдающих гигиену рук, выросла с 40,0% (60 из 150) до обучения до 63,3% (95 из 150) после. Данные парные, поэтому применен критерий Мак-Немара: χ² = 21,0 (с поправкой на непрерывность), p < 0,001. Из несогласованных пар 45 сотрудников стали соблюдать гигиену рук, а 10 перестали — улучшение не у всех. Ограничения: нет контрольной группы без обучения, возможен эффект наблюдателя (Хоторна) и сезонные изменения — причинный вывод об эффекте обучения ограничен.',
      typesRepeat: 'Типы переменных: два бинарных измерения одного человека',
      methodSecondTryRepeat: 'Почему для парных бинарных данных — Мак-Немар, а не χ² Пирсона',
      methodFailedRepeat: 'Критерий Мак-Немара для парных данных',
      aiFound: 'Найдена ошибка ИИ: «улучшение у всех», хотя 10 сотрудников стали соблюдать хуже',
      aiMissed: 'Ошибка ИИ не найдена (фрагмент 3: улучшение не у всех — 10 сотрудников после обучения перестали соблюдать гигиену рук)',
      aiRepeat: 'Чтение таблицы парных данных и несогласованных пар',
      disputeSteps: ['Шаг 7. Интерпретация', 'Шаг 8. Проверка ИИ', 'Шаг 5. Выбор метода'],
    },
    tutor: {
      1: ['Что такое пять моментов гигиены рук ВОЗ?', 'Что такое дизайн «до/после»?'],
      2: ['Как найти дубликаты идентификаторов?', 'Как проверить пустые значения?'],
      3: ['Чем парные данные отличаются от независимых?', 'Что здесь исход?'],
      5: ['Почему нельзя применить обычный χ² к парным данным?', 'Что такое несогласованные пары?'],
      9: ['Как читать таблицу «до × после»?', 'Что такое эффект Хоторна?'],
      10: ['Как подготовиться к следующему кейсу?'],
    },
  },

  kk: {
    title: 'Қызметкерлерді оқытуға дейін және одан кейін қол гигиенасы',
    shortTitle: 'Қол гигиенасы',
    situation: {
      paragraphs: [
        'Сіз — Оқу аумағындағы аурухананың инфекциялық бақылау жөніндегі маманысыз. Бөлімшелерде ДДСҰ-ның бес сәті бойынша қол гигиенасына оқыту өткізілді. Инфекциялық бақылау комиссиясына есеп үшін оқытудан кейін қол гигиенасын сақтау өзгерді ме, соны бағалау керек.',
        'Бір **150** қызметкер оқытуға дейін және одан бір ай өткен соң бақыланды. Әрқайсысы үшін барлық бақыланған сәттерде қол гигиенасын сақтады ма, белгіленді (1 — иә, 0 — жоқ). Өлшемдер жұптық: «дейін» және «кейін» бір адамға қатысты. Оқытылмаған бақылау тобы болған жоқ.',
      ],
      goal: 'Кейстен кейін не істей аласыз: жұптық бинарлы деректерді тану, Мак-Немар критерийін қолдану, сәйкес келмейтін жұптарды оқу және бақылау тобы жоқ «дейін/кейін» дизайнының шектеулерін атау.',
    },
    dataErrors: {
      4: '«Кейін» сақтау = 3 — тек 1 және 0 рұқсат етілген',
      8: 'Бөлімше көрсетілмеген — бос мән',
      13: 'Қызметкер нөмірі 12 қайталанады (идентификатор көшірмесі)',
    },
    retryHint: 'Бинарлы айнымалылардың рұқсат етілген мәндерін, бос ұяшықтарды және қызметкер нөмірлерінің бірегейлігін тексеріңіз.',
    allFoundNote: 'Үш мәселенің бәрі табылды. Талдауда мәндер бақылау парақтары бойынша түзетілді; олар қорытындыға әсер етпейді.',
    variables: {
      id: 'Қызметкер нөмірі', profession: 'Лауазымы', department: 'Бөлімше',
      hh_before: 'Оқытуға дейін қол гигиенасын сақтау (1 — иә, 0 — жоқ)', hh_after: 'Оқытудан кейін қол гигиенасын сақтау (1 — иә, 0 — жоқ)',
    },
    method: {
      question: 'Оқытудан кейін қол гигиенасын сақтайтын қызметкерлер үлесі өзгерді ме, соны тексеру керек. Бір адамдар екі рет бақыланды, нәтиже бинарлы. Қай әдіс сәйкес келеді?',
      options: ['Екі тәуелсіз топқа арналған Пирсон χ²-критерийі', 'Жұптық бинарлы деректерге арналған Мак-Немар критерийі', 'Жұптық t-критерий', 'Манн–Уитни критерийі', 'Жұптылықты ескермейтін логистикалық регрессия'],
      retryHint: 'Ойланыңыз: «дейін» және «кейін» — бір адамдар, ал нәтиже — иә/жоқ. Бинарлы нәтиже үшін жұптылықты қай критерий ескереді?',
      failNote: 'Екі әрекет те пайдаланылды. Бағыт: жұптық бинарлы деректерге (бір адам — екі өлшем) Мак-Немар критерийі қолданылады; ол сәйкес келмейтін жұптарды салыстырады. Әдіс дебрифингте даму аймағы ретінде белгіленді.',
    },
    errors: {
      R: 'Error in mcnemar.test(tab): кесте 2×2 болуы керек — баған атауларын тексеріңіз.',
      Python: 'KeyError: кестеде мұндай баған жоқ.',
    },
    chartTitle: 'Қол гигиенасын сақтайтын қызметкерлер үлесі',
    groups: ['Оқытуға дейін', 'Оқытудан кейін'],
    checklist: ['Дейін және кейін сақтау үлестері', 'Мак-Немар критерийі: статистика және p', 'Сәйкес келмейтін жұптар: 45 жақсарды, 10 нашарлады', 'Шектеулер: бақылау тобы жоқ, бақылаушы әсері'],
    fragments: [
      'Қол гигиенасын сақтау 40,0%-дан (150-ден 60) 63,3%-ға (150-ден 95) өсті.',
      'Мак-Немар критерийі: χ² = 21,0; p < 0,001 — өзгеріс статистикалық маңызды.',
      'Демек, оқыту қол гигиенасын сақтауды барлық қызметкерлерде ерекшеліксіз арттырды.',
      'Бақылау тобы болмағандықтан, өсімнің бір бөлігі бақылаушы (Хоторн) әсерімен түсіндірілуі мүмкін.',
    ],
    debrief: {
      referenceConclusion: 'Эталон қорытынды: қол гигиенасын сақтайтын қызметкерлер үлесі оқытуға дейінгі 40,0%-дан (150-ден 60) кейінгі 63,3%-ға (150-ден 95) өсті. Деректер жұптық, сондықтан Мак-Немар критерийі қолданылды: χ² = 21,0 (үздіксіздікке түзетумен), p < 0,001. Сәйкес келмейтін жұптардың 45 қызметкері қол гигиенасын сақтай бастады, ал 10-ы сақтауды тоқтатты — жақсару бәрінде емес. Шектеулер: оқытылмаған бақылау тобы жоқ, бақылаушы (Хоторн) әсері және маусымдық өзгерістер болуы мүмкін — оқыту әсері туралы себепті қорытынды шектеулі.',
      typesRepeat: 'Айнымалылар түрлері: бір адамның екі бинарлы өлшемі',
      methodSecondTryRepeat: 'Неге жұптық бинарлы деректерге Пирсон χ² емес, Мак-Немар',
      methodFailedRepeat: 'Жұптық деректерге арналған Мак-Немар критерийі',
      aiFound: 'ЖИ қатесі табылды: «барлығында жақсарды», бірақ 10 қызметкер нашарлады',
      aiMissed: 'ЖИ қатесі табылмады (3-фрагмент: жақсару бәрінде емес — 10 қызметкер оқытудан кейін қол гигиенасын сақтауды тоқтатты, нашарлады)',
      aiRepeat: 'Жұптық деректер кестесін және сәйкес келмейтін жұптарды оқу',
      disputeSteps: ['7-қадам. Интерпретация', '8-қадам. ЖИ-ді тексеру', '5-қадам. Әдісті таңдау'],
    },
    tutor: {
      1: ['ДДСҰ-ның қол гигиенасының бес сәті қандай?', '«Дейін/кейін» дизайны деген не?'],
      2: ['Идентификатор көшірмелерін қалай табуға болады?', 'Бос мәндерді қалай тексеруге болады?'],
      3: ['Жұптық деректер тәуелсіз деректерден қалай ерекшеленеді?', 'Мұнда нәтиже қайсы?'],
      5: ['Неге жұптық деректерге қарапайым χ² қолдануға болмайды?', 'Сәйкес келмейтін жұптар деген не?'],
      9: ['«Дейін × кейін» кестесін қалай оқуға болады?', 'Хоторн әсері деген не?'],
      10: ['Келесі кейске қалай дайындалуға болады?'],
    },
  },

  en: {
    title: 'Hand hygiene before and after staff training',
    shortTitle: 'Hand hygiene',
    situation: {
      paragraphs: [
        'You are the infection control specialist of a hospital in the Training Territory. The wards held hand hygiene training based on the WHO five moments. You need to assess whether hand hygiene compliance changed after the training — for a report to the infection control committee.',
        'The same **150** staff members were observed before the training and one month after it. For each person it was recorded whether they performed hand hygiene at all observed moments (1 — yes, 0 — no). The measurements are paired: “before” and “after” refer to the same person. There was no control group without training.',
      ],
      goal: 'After this case you will be able to recognise paired binary data, apply the McNemar test, read discordant pairs and name the limitations of a before/after design without a control group.',
    },
    dataErrors: {
      4: 'Compliance “after” = 3 — only 1 and 0 are allowed',
      8: 'Department missing — empty value',
      13: 'Employee number 12 is repeated (duplicate identifier)',
    },
    retryHint: 'Check the allowed values of binary variables, empty cells and whether employee numbers are unique.',
    allFoundNote: 'All three problems found. The values are corrected from the observation sheets in the analysis; they do not affect the result.',
    variables: {
      id: 'Employee number', profession: 'Position', department: 'Department',
      hh_before: 'Hand hygiene compliance before training (1 — yes, 0 — no)', hh_after: 'Hand hygiene compliance after training (1 — yes, 0 — no)',
    },
    method: {
      question: 'You need to test whether the proportion of staff complying with hand hygiene changed after the training. The same people were observed twice; the outcome is binary. Which method fits?',
      options: ['Pearson’s χ² test for two independent groups', 'McNemar test for paired binary data', 'Paired t-test', 'Mann–Whitney test', 'Logistic regression ignoring the pairing'],
      retryHint: 'Think: “before” and “after” are the same people, and the outcome is yes/no. Which test accounts for pairing with a binary outcome?',
      failNote: 'Both attempts used. Direction: for paired binary data (one person — two measurements) the McNemar test is used; it compares the discordant pairs. The method is marked as an area for growth in the debriefing.',
    },
    errors: {
      R: 'Error in mcnemar.test(tab): the table must be 2×2 — check the column names.',
      Python: 'KeyError: column not found in the table.',
    },
    chartTitle: 'Proportion of staff complying with hand hygiene',
    groups: ['Before training', 'After training'],
    checklist: ['Compliance proportions before and after', 'McNemar test: statistic and p', 'Discordant pairs: 45 improved, 10 got worse', 'Limitations: no control group, observer effect'],
    fragments: [
      'Hand hygiene compliance rose from 40.0% (60 of 150) to 63.3% (95 of 150).',
      'McNemar test: χ² = 21.0; p < 0.001 — the change is statistically significant.',
      'Therefore, the training improved hand hygiene compliance in every staff member without exception.',
      'Without a control group, part of the increase may be due to the observer (Hawthorne) effect.',
    ],
    debrief: {
      referenceConclusion: 'Reference conclusion: the proportion of staff complying with hand hygiene rose from 40.0% (60 of 150) before the training to 63.3% (95 of 150) after it. The data are paired, so the McNemar test was used: χ² = 21.0 (with continuity correction), p < 0.001. Among the discordant pairs, 45 staff members started to comply and 10 stopped — not everyone improved. Limitations: there is no control group without training, and the observer (Hawthorne) effect and seasonal changes are possible — a causal conclusion about the training effect is limited.',
      typesRepeat: 'Variable types: two binary measurements of the same person',
      methodSecondTryRepeat: 'Why paired binary data need McNemar rather than Pearson’s χ²',
      methodFailedRepeat: 'McNemar test for paired data',
      aiFound: 'AI error found: “everyone improved”, although 10 staff members got worse',
      aiMissed: 'AI error not found (fragment 3: not everyone improved — 10 staff members stopped complying after the training, they got worse)',
      aiRepeat: 'Reading a paired table and discordant pairs',
      disputeSteps: ['Step 7. Interpretation', 'Step 8. AI check', 'Step 5. Choosing the method'],
    },
    tutor: {
      1: ['What are the WHO five moments for hand hygiene?', 'What is a before/after design?'],
      2: ['How do I find duplicate identifiers?', 'How do I check for empty values?'],
      3: ['How do paired data differ from independent data?', 'Which variable is the outcome here?'],
      5: ['Why can’t the usual χ² test be used for paired data?', 'What are discordant pairs?'],
      9: ['How do I read a “before × after” table?', 'What is the Hawthorne effect?'],
      10: ['How do I prepare for the next case?'],
    },
  },
}

/** Вывод настоящего запуска (WebR 0.4.2 / Pyodide 0.26.4) — снят настоящим запуском 14.12.2026. */
const OUTPUTS: CaseDefinition['code']['outputs'] = {
  R: "      after\nbefore  0  1\n     0 45 45\n     1 10 50\nbefore  after \n 0.400  0.633 \n\n\tMcNemar's Chi-squared test with continuity correction\n\ndata:  tab\nMcNemar's chi-squared = 21.018, df = 1, p-value = 4.549e-06",
  Python: "hh_after    0   1\nhh_before        \n0          45  45\n1          10  50\n0.4 0.633\n21.018 4.549454738500188e-06",
}

const COLUMNS = ['id', 'profession', 'department', 'hh_before', 'hh_after']

export function buildCase25(lang: Lang): CaseDefinition {
  const T = TEXT[lang]
  return {
    id: '25',
    title: T.title,
    shortTitle: T.shortTitle,
    situation: T.situation,
    data: {
      fileName: 'case25_hand_hygiene.csv',
      totalRows: 150,
      columns: COLUMNS,
      preview: generateCase25Rows(lang).slice(0, 15),
      errors: T.dataErrors,
      retryHint: T.retryHint,
      allFoundNote: T.allFoundNote,
      csv: () => toCsv(COLUMNS, generateCase25Rows(lang, false)),
    },
    variables: [
      { key: 'id', label: T.variables.id, expected: 'id' },
      { key: 'profession', label: T.variables.profession, expected: 'n', accepted: ['b'] },
      { key: 'department', label: T.variables.department, expected: 'n' },
      { key: 'hh_before', label: T.variables.hh_before, expected: 'b', accepted: ['n'] },
      { key: 'hh_after', label: T.variables.hh_after, expected: 'b', accepted: ['n'] },
    ],
    outcome: 'hh_after',
    outcomeAlso: ['hh_before'],
    method: { ...T.method, correct: 1 },
    code: {
      templates: {
        R: [
          'd <- read.csv("case25_hand_hygiene.csv")',
          'tab <- table(before = d$[0], after = d$[1])',
          'print(tab)',
          'round(c(before = sum(tab["1", ]) / sum(tab), after = sum(tab[, "1"]) / sum(tab)), 3)',
          'mcnemar.test(tab)',
        ],
        Python: [
          'import pandas as pd',
          'from statsmodels.stats.contingency_tables import mcnemar',
          'd = pd.read_csv("case25_hand_hygiene.csv")',
          'tab = pd.crosstab(d["[0]"], d["[1]"])',
          'print(tab)',
          'print(round(tab.loc[1, :].sum() / tab.values.sum(), 3), round(tab.loc[:, 1].sum() / tab.values.sum(), 3))',
          'r = mcnemar(tab.values, exact=False, correction=True)',
          'print(round(r.statistic, 3), r.pvalue)',
        ],
      },
      blankAnswers: ['hh_before', 'hh_after'],
      freeRequired: [{ source: 'mcnemar', flags: 'i' }, { source: 'hh_before' }, { source: 'hh_after' }],
      outputs: OUTPUTS,
      errors: T.errors,
      chart: { title: T.chartTitle, bars: [[T.groups[0], 40.0], [T.groups[1], 63.3]] },
    },
    interpretation: {
      checklist: [
        { label: T.checklist[0], pattern: PATTERNS.shares },
        { label: T.checklist[1], pattern: PATTERNS.test },
        { label: T.checklist[2], pattern: PATTERNS.discordant },
        { label: T.checklist[3], pattern: PATTERNS.limitation },
      ],
    },
    aiTrap: { fragments: T.fragments, wrongIndex: 2, explanation: PATTERNS.aiTrap },
    debrief: T.debrief,
    tutor: { quick: T.tutor },
  }
}
