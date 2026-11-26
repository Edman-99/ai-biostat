import type { Lang } from '@/api/types'
import type { CaseDefinition, Pattern } from '@/domain/cases/CaseDefinition'
import { int, rng, shuffledUnits } from '../shared/synthetic'
import { toCsv } from '@/domain/analysis/Dataset'

/**
 * Кейс 41 (ОП «Стоматология»). Кариес у 12-летних школьников: индекс КПУ (DMFT) в районе с фторированной водой (A)
 * и без неё (B); две независимые группы, скошенная счётная переменная → критерий Манна–Уитни, медианы и IQR.
 * Вымышленный кейс (Claude, 26.11.2026) — нужна экспертиза (стоматолог + биостатистик), KZ — черновик для вычитки.
 * Таблица частот КПУ (значение: число детей):
 *   A (n = 80): 0:28, 1:16, 2:12, 3:9, 4:6, 5:4, 6:3, 7:1, 8:1
 *   B (n = 80): 0:12, 1:10, 2:12, 3:13, 4:10, 5:8, 6:6, 7:4, 8:2, 9:1, 10:1, 12:1
 * Эталон (pandas/scipy, квантили как R type 7): медиана A 1 (IQR 0–3), B 3 (IQR 1–5); средние 1,8 и 3,3;
 * U (= W в R) = 2049,5; p = 6,90e-05 (асимптотика с поправкой на связи и непрерывность); без кариеса 35% и 15%.
 */
const SEX: Record<Lang, { m: string; f: string }> = { ru: { m: 'М', f: 'Ж' }, kk: { m: 'Е', f: 'Ә' }, en: { m: 'M', f: 'F' } }

const DMFT_A: [number, number][] = [[0, 28], [1, 16], [2, 12], [3, 9], [4, 6], [5, 4], [6, 3], [7, 1], [8, 1]]
const DMFT_B: [number, number][] = [[0, 12], [1, 10], [2, 12], [3, 13], [4, 10], [5, 8], [6, 6], [7, 4], [8, 2], [9, 1], [10, 1], [12, 1]]

export function generateCase41Rows(lang: Lang = 'ru', dirty = true) {
  const R = rng(4141)
  const units = shuffledUnits<[string, number]>(R, [
    ...DMFT_A.map(([v, n]) => [['A', v], n] as [[string, number], number]),
    ...DMFT_B.map(([v, n]) => [['B', v], n] as [[string, number], number]),
  ])
  const rows = units.map(([district, dmft], i) => ({
    id: i + 1,
    district,
    age: int(R, 11, 13),
    sex: R() < 0.5 ? SEX[lang].m : SEX[lang].f,
    brushing_twice: R() < (district === 'A' ? 0.7 : 0.5) ? 1 : 0,
    dmft,
  }))
  if (!dirty) return rows
  // «грязь» для шага 2
  rows[2].dmft = 35
  rows[6].age = 120
  rows[10].district = rows[10].district.toLowerCase()
  return rows
}

const PATTERNS = {
  medians: { source: '(медиан|median|квартил|quartile|IQR|ИҚР|МКР)', flags: 'i' },
  test: { source: '(\\bU\\s*=|\\bW\\s*=|2049|манн|mann|уитни|whitney|wilcox|p\\s*[=<])', flags: 'i' },
  direction: { source: '(ниже|меньше|выше|больше|төмен|жоғары|азырақ|көбірек|lower|higher|fewer|less|more)', flags: 'i' },
  limitation: { source: '(причин|огранич|не доказ|наблюдат|смешив|одномомент|себеп|шектеу|дәлелде|бақылау|басқа фактор|caus|limit|not prove|observational|confound|cross-sectional|other factor)', flags: 'i' },
  aiTrap: { source: '(причин|доказ|смешив|друг(ие|их) фактор|гигиен|питани|одномомент|себеп|дәлелде|басқа фактор|бір сәттік|тамақтан|cause|causal|prove|confound|cross-sectional|other factors|hygiene|diet)', flags: 'i' },
} satisfies Record<string, Pattern>

interface Text {
  title: string
  shortTitle: string
  situation: CaseDefinition['situation']
  dataErrors: Record<number, string>
  retryHint: string
  allFoundNote: string
  variables: Record<'id' | 'district' | 'age' | 'sex' | 'brush' | 'dmft', string>
  method: Omit<CaseDefinition['method'], 'correct'>
  errors: CaseDefinition['code']['errors']
  chartTitle: string
  bars: [string, string]
  checklist: [string, string, string, string]
  fragments: string[]
  debrief: CaseDefinition['debrief']
  tutor: CaseDefinition['tutor']['quick']
}

const TEXT: Record<Lang, Text> = {
  ru: {
    title: 'Кариес у 12-летних школьников: индекс КПУ в двух районах',
    shortTitle: 'Кариес и фторирование воды',
    situation: {
      paragraphs: [
        'Вы — врач-стоматолог отдела профилактики стоматологических заболеваний Учебной территории. В Районе A водопроводная вода фторируется (fluoridation), в Районе B — нет. Перед планированием школьной программы профилактики руководитель просит сравнить поражённость кариесом (dental caries) у детей двух районов.',
        'На плановом осмотре обследованы **160** школьников 11–13 лет (по **80** в каждом районе). Для каждого ребёнка записан индекс КПУ (DMFT) постоянных зубов — число кариозных, пломбированных и удалённых зубов — и чистит ли он зубы дважды в день.',
      ],
      goal: 'Что вы будете уметь после кейса: описывать скошенную счётную переменную медианой и межквартильным размахом (IQR), сравнивать две независимые группы критерием Манна–Уитни и не делать причинных выводов из одномоментного сравнения.',
    },
    dataErrors: {
      3: 'КПУ = 35 — невозможно: у ребёнка не больше 28–32 постоянных зубов',
      7: 'Возраст 120 лет — опечатка (вероятно, 12)',
      11: 'Код района записан строчной буквой — для программы это отдельная, третья категория',
    },
    retryHint: 'Проверьте допустимый диапазон индекса КПУ, возраст и одинаковость записи кодов района.',
    allFoundNote: 'Все три проблемы найдены. В анализе значения исправлены по карте осмотра; на сравнение районов они не влияют.',
    variables: {
      id: 'Номер ребёнка', district: 'Район (A — фторированная вода, B — нет)', age: 'Возраст, лет', sex: 'Пол',
      brush: 'Чистит зубы дважды в день (1 — да, 0 — нет)', dmft: 'Индекс КПУ (DMFT), число зубов',
    },
    method: {
      question: 'Нужно сравнить индекс КПУ у школьников двух районов. Распределение КПУ сильно скошено вправо, много нулей. Какой метод подходит?',
      options: ['t-критерий Стьюдента для независимых групп по среднему КПУ', 'Критерий Манна–Уитни (Mann–Whitney U) для двух независимых групп', 'Парный t-критерий', 'χ²-критерий для доли детей с КПУ > 0', 'Корреляция Пирсона между районом и КПУ'],
      retryHint: 'Подумайте: группы независимы? Похоже ли распределение КПУ на нормальное? Что теряется, если превратить КПУ в «есть/нет кариес»?',
      failNote: 'Обе попытки использованы. Направление: скошенную счётную переменную в двух независимых группах сравнивают непараметрическим критерием Манна–Уитни и описывают медианой и IQR. Метод отмечен в дебрифинге как зона роста.',
    },
    errors: {
      R: "Error in eval(predvars, data, env): объект не найден — проверьте название столбца.",
      Python: 'KeyError: столбец не найден в таблице.',
    },
    chartTitle: 'Доля детей без кариеса (КПУ = 0)',
    bars: ['Район A (фторирование)', 'Район B'],
    checklist: ['Медианы и IQR КПУ в двух районах', 'Статистика U (W) и p-значение', 'Направление различия: в каком районе КПУ ниже', 'Ограничение: одномоментное сравнение, смешивающие факторы'],
    fragments: [
      'Медиана индекса КПУ у школьников Района A — 1 (IQR 0–3), Района B — 3 (IQR 1–5).',
      'Критерий Манна–Уитни: U = 2049,5; p < 0,001.',
      'Следовательно, фторирование воды снижает кариес у школьников вдвое.',
      'Для уточнения стоит учесть гигиену полости рта и доступ к стоматологической помощи.',
    ],
    debrief: {
      referenceConclusion: 'Эталонный вывод: медиана индекса КПУ у школьников Района A (фторированная вода) — 1 (IQR 0–3), Района B — 3 (IQR 1–5). По критерию Манна–Уитни различие статистически значимо (U = 2049,5; p < 0,001): в Районе A поражённость кариесом ниже, детей без кариеса 35% против 15%. Это одномоментное наблюдательное сравнение двух районов: они могут различаться гигиеной, питанием и доступом к стоматологу (смешивающие факторы), поэтому доказать, что причина именно во фторировании, нельзя.',
      typesRepeat: 'Типы переменных: счётная количественная (КПУ) и номинальная (район)',
      methodSecondTryRepeat: 'Критерий Манна–Уитни для скошенных данных',
      methodFailedRepeat: 'Непараметрическое сравнение двух независимых групп',
      aiFound: 'Найдена ошибка ИИ: причинный вывод из одномоментного сравнения районов',
      aiMissed: 'Ошибка ИИ не найдена (фрагмент 3: одномоментное сравнение не доказывает, что причина во фторировании, — районы различаются и другими факторами, гигиеной и питанием; «вдвое» по медианам тоже неверно)',
      aiRepeat: 'Связь и причина в наблюдательных исследованиях',
      disputeSteps: ['Шаг 7. Интерпретация', 'Шаг 8. Проверка ИИ', 'Шаг 5. Выбор метода'],
    },
    tutor: {
      1: ['Что такое индекс КПУ (DMFT)?', 'Как фторирование воды связано с кариесом?'],
      2: ['Какие значения КПУ невозможны?', 'Почему «a» и «A» — это разные категории для программы?'],
      3: ['КПУ — количественная или порядковая переменная?', 'Что здесь исход, а что — фактор?'],
      5: ['Когда вместо t-критерия выбирают критерий Манна–Уитни?', 'Почему скошенные данные описывают медианой?'],
      6: ['Что делает функция wilcox.test() в R?', 'Что такое межквартильный размах (IQR)?'],
      9: ['Почему из одномоментного исследования нельзя сделать вывод о причине?'],
      10: ['Как подготовиться к следующему кейсу?'],
    },
  },

  kk: {
    title: '12 жастағы оқушылардағы тіс жегісі: екі аудандағы КПУ индексі',
    shortTitle: 'Тіс жегісі және суды фторлау',
    situation: {
      paragraphs: [
        'Сіз — Оқу аумағындағы стоматологиялық аурулардың алдын алу бөлімінің дәрігер-стоматологысыз. A ауданында су құбырындағы су фторланады (fluoridation), B ауданында — жоқ. Мектептік алдын алу бағдарламасын жоспарлау алдында басшы екі аудандағы балалардың тіс жегісімен (dental caries) зақымдануын салыстыруды сұрайды.',
        'Жоспарлы тексеруде 11–13 жастағы **160** оқушы қаралды (әр ауданда **80**). Әр бала үшін тұрақты тістердің КПУ индексі (DMFT) — жегі шалған, пломбаланған және жұлынған тістер саны — және тісін күніне екі рет тазалайтыны жазылды.',
      ],
      goal: 'Кейстен кейін не істей аласыз: қисайған санақ айнымалысын медиана мен квартильаралық құлашпен (IQR) сипаттау, екі тәуелсіз топты Манн–Уитни критерийімен салыстыру және бір сәттік салыстырудан себеп туралы қорытынды жасамау.',
    },
    dataErrors: {
      3: 'КПУ = 35 — мүмкін емес: балада 28–32-ден артық тұрақты тіс болмайды',
      7: 'Жасы 120 жыл — қате басылған (шамасы, 12)',
      11: 'Аудан коды кіші әріппен жазылған — бағдарлама үшін бұл бөлек, үшінші санат',
    },
    retryHint: 'КПУ индексінің рұқсат етілген ауқымын, жасты және аудан кодтарының бірдей жазылуын тексеріңіз.',
    allFoundNote: 'Үш мәселенің бәрі табылды. Талдауда мәндер тексеру картасы бойынша түзетілді; олар аудандарды салыстыруға әсер етпейді.',
    variables: {
      id: 'Бала нөмірі', district: 'Аудан (A — фторланған су, B — жоқ)', age: 'Жасы, жыл', sex: 'Жынысы',
      brush: 'Тісін күніне екі рет тазалайды (1 — иә, 0 — жоқ)', dmft: 'КПУ индексі (DMFT), тістер саны',
    },
    method: {
      question: 'Екі аудандағы оқушылардың КПУ индексін салыстыру керек. КПУ таралуы оңға қарай қатты қисайған, нөлдер көп. Қай әдіс сәйкес келеді?',
      options: ['Орташа КПУ бойынша тәуелсіз топтарға арналған Стьюдент t-критерийі', 'Екі тәуелсіз топқа арналған Манн–Уитни критерийі (Mann–Whitney U)', 'Жұптық t-критерий', 'КПУ > 0 балалар үлесіне арналған χ²-критерий', 'Аудан мен КПУ арасындағы Пирсон корреляциясы'],
      retryHint: 'Ойланыңыз: топтар тәуелсіз бе? КПУ таралуы қалыптыға ұқсай ма? КПУ-ды «жегі бар/жоқ» деп өзгертсе, не жоғалады?',
      failNote: 'Екі әрекет те пайдаланылды. Бағыт: екі тәуелсіз топтағы қисайған санақ айнымалысы параметрлік емес Манн–Уитни критерийімен салыстырылады және медиана мен IQR арқылы сипатталады. Әдіс дебрифингте даму аймағы ретінде белгіленді.',
    },
    errors: {
      R: 'Error in eval(predvars, data, env): нысан табылмады — баған атауын тексеріңіз.',
      Python: 'KeyError: кестеде мұндай баған жоқ.',
    },
    chartTitle: 'Тіс жегісі жоқ балалар үлесі (КПУ = 0)',
    bars: ['A ауданы (фторлау)', 'B ауданы'],
    checklist: ['Екі аудандағы КПУ медианалары және IQR', 'U (W) статистикасы және p-мәні', 'Айырманың бағыты: қай ауданда КПУ төмен', 'Шектеу: бір сәттік салыстыру, шатастырушы факторлар'],
    fragments: [
      'A ауданы оқушыларындағы КПУ индексінің медианасы — 1 (IQR 0–3), B ауданында — 3 (IQR 1–5).',
      'Манн–Уитни критерийі: U = 2049,5; p < 0,001.',
      'Демек, суды фторлау оқушылардағы тіс жегісін екі есе азайтады.',
      'Нақтылау үшін ауыз қуысының гигиенасын және стоматологиялық көмекке қолжетімділікті ескерген жөн.',
    ],
    debrief: {
      referenceConclusion: 'Эталон қорытынды: A ауданы (фторланған су) оқушыларындағы КПУ индексінің медианасы — 1 (IQR 0–3), B ауданында — 3 (IQR 1–5). Манн–Уитни критерийі бойынша айырма статистикалық маңызды (U = 2049,5; p < 0,001): A ауданында тіс жегісімен зақымдану төмен, жегісі жоқ балалар 35% және 15%. Бұл екі ауданның бір сәттік бақылаулық салыстыруы: олар гигиенасы, тамақтануы және стоматологқа қолжетімділігі бойынша ерекшеленуі мүмкін (басқа факторлар, шатастырушы факторлар), сондықтан себеп дәл фторлауда екенін дәлелдеуге болмайды.',
      typesRepeat: 'Айнымалылар түрлері: санақ сандық (КПУ) және номиналды (аудан)',
      methodSecondTryRepeat: 'Қисайған деректерге арналған Манн–Уитни критерийі',
      methodFailedRepeat: 'Екі тәуелсіз топты параметрлік емес салыстыру',
      aiFound: 'ЖИ қатесі табылды: аудандарды бір сәттік салыстырудан себеп туралы қорытынды',
      aiMissed: 'ЖИ қатесі табылмады (3-фрагмент: бір сәттік салыстыру себеп фторлауда екенін дәлелдемейді — аудандар басқа факторлармен, гигиенамен және тамақтанумен де ерекшеленеді; медианалар бойынша «екі есе» де дұрыс емес)',
      aiRepeat: 'Бақылаулық зерттеулердегі байланыс пен себеп',
      disputeSteps: ['7-қадам. Интерпретация', '8-қадам. ЖИ-ді тексеру', '5-қадам. Әдісті таңдау'],
    },
    tutor: {
      1: ['КПУ индексі (DMFT) деген не?', 'Суды фторлау тіс жегісімен қалай байланысты?'],
      2: ['КПУ-дың қандай мәндері мүмкін емес?', 'Неге «a» мен «A» бағдарлама үшін әртүрлі санаттар?'],
      3: ['КПУ — сандық па, әлде реттік айнымалы ма?', 'Мұнда нәтиже (outcome) не, ал фактор не?'],
      5: ['t-критерийдің орнына Манн–Уитни критерийі қашан таңдалады?', 'Неге қисайған деректер медианамен сипатталады?'],
      6: ['R-дегі wilcox.test() функциясы не істейді?', 'Квартильаралық құлаш (IQR) деген не?'],
      9: ['Неге бір сәттік зерттеуден себеп туралы қорытынды жасауға болмайды?'],
      10: ['Келесі кейске қалай дайындалуға болады?'],
    },
  },

  en: {
    title: 'Dental caries in 12-year-old schoolchildren: DMFT index in two districts',
    shortTitle: 'Caries and water fluoridation',
    situation: {
      paragraphs: [
        'You are a dentist in the dental disease prevention department of the Training Territory. In District A tap water is fluoridated (fluoridation); in District B it is not. Before planning a school prevention programme, your manager asks you to compare the burden of dental caries among children in the two districts.',
        'At a routine check-up **160** schoolchildren aged 11–13 were examined (**80** in each district). For each child the DMFT index of permanent teeth — the number of decayed, missing and filled teeth — was recorded, as well as whether the child brushes twice a day.',
      ],
      goal: 'After this case you will be able to describe a skewed count variable with the median and interquartile range (IQR), compare two independent groups with the Mann–Whitney test, and avoid causal conclusions from a cross-sectional comparison.',
    },
    dataErrors: {
      3: 'DMFT = 35 — impossible: a child has no more than 28–32 permanent teeth',
      7: 'Age of 120 years — a typo (probably 12)',
      11: 'District code written in lower case — for the software this is a separate, third category',
    },
    retryHint: 'Check the allowed range of the DMFT index, age, and whether district codes are written consistently.',
    allFoundNote: 'All three problems found. The values are corrected from the examination records in the analysis; they do not affect the comparison of districts.',
    variables: {
      id: 'Child number', district: 'District (A — fluoridated water, B — not)', age: 'Age, years', sex: 'Sex',
      brush: 'Brushes twice a day (1 — yes, 0 — no)', dmft: 'DMFT index, number of teeth',
    },
    method: {
      question: 'You need to compare the DMFT index of schoolchildren in the two districts. The DMFT distribution is strongly right-skewed with many zeros. Which method fits?',
      options: ["Independent-samples Student's t-test on mean DMFT", 'Mann–Whitney U test for two independent groups', 'Paired t-test', 'χ² test for the proportion of children with DMFT > 0', 'Pearson correlation between district and DMFT'],
      retryHint: 'Think: are the groups independent? Does the DMFT distribution look normal? What is lost if DMFT is turned into “caries yes/no”?',
      failNote: 'Both attempts used. Direction: a skewed count variable in two independent groups is compared with the non-parametric Mann–Whitney test and described with the median and IQR. The method is marked as an area for growth in the debriefing.',
    },
    errors: {
      R: "Error in eval(predvars, data, env): object not found — check the column name.",
      Python: 'KeyError: column not found in the table.',
    },
    chartTitle: 'Proportion of caries-free children (DMFT = 0)',
    bars: ['District A (fluoridation)', 'District B'],
    checklist: ['Medians and IQR of DMFT in both districts', 'U (W) statistic and p-value', 'Direction of the difference: where DMFT is lower', 'Limitation: cross-sectional comparison, confounding factors'],
    fragments: [
      'The median DMFT among schoolchildren in District A is 1 (IQR 0–3), and in District B it is 3 (IQR 1–5).',
      'Mann–Whitney test: U = 2049.5; p < 0.001.',
      'Therefore, water fluoridation halves dental caries in schoolchildren.',
      'To refine this, oral hygiene and access to dental care should be taken into account.',
    ],
    debrief: {
      referenceConclusion: 'Reference conclusion: the median DMFT among schoolchildren in District A (fluoridated water) is 1 (IQR 0–3), and in District B it is 3 (IQR 1–5). By the Mann–Whitney test the difference is statistically significant (U = 2049.5; p < 0.001): caries experience is lower in District A, with 35% versus 15% of children caries-free. This is a cross-sectional observational comparison of two districts: they may differ in hygiene, diet and access to a dentist (confounding factors), so it cannot prove that fluoridation is the cause.',
      typesRepeat: 'Variable types: quantitative count (DMFT) and nominal (district)',
      methodSecondTryRepeat: 'Mann–Whitney test for skewed data',
      methodFailedRepeat: 'Non-parametric comparison of two independent groups',
      aiFound: 'AI error found: a causal conclusion from a cross-sectional comparison of districts',
      aiMissed: 'AI error not found (fragment 3: a cross-sectional comparison does not prove that fluoridation is the cause — the districts also differ in other factors such as hygiene and diet; “halves” based on medians is also wrong)',
      aiRepeat: 'Association and causation in observational studies',
      disputeSteps: ['Step 7. Interpretation', 'Step 8. AI check', 'Step 5. Choice of method'],
    },
    tutor: {
      1: ['What is the DMFT index?', 'How is water fluoridation related to caries?'],
      2: ['Which DMFT values are impossible?', 'Why are “a” and “A” different categories for the software?'],
      3: ['Is DMFT a quantitative or an ordinal variable?', 'What is the outcome here, and what is the factor?'],
      5: ['When is the Mann–Whitney test chosen instead of the t-test?', 'Why are skewed data described with the median?'],
      6: ['What does the wilcox.test() function do in R?', 'What is the interquartile range (IQR)?'],
      9: ['Why can a cross-sectional study not show cause?'],
      10: ['How do I prepare for the next case?'],
    },
  },
}

// выводы сняты настоящим запуском в браузере (WebR 0.4.2 / Pyodide 0.26.4), 26.11.2026
const OUTPUTS: CaseDefinition['code']['outputs'] = {
  R: "  district dmft.25% dmft.50% dmft.75%\n1        A        0        1        3\n2        B        1        3        5\n\n\tWilcoxon rank sum test with continuity correction\n\ndata:  dmft by district\nW = 2049.5, p-value = 6.903e-05\nalternative hypothesis: true location shift is not equal to 0",
  Python: "          0.25  0.50  0.75\ndistrict                  \nA          0.0   1.0   3.0\nB          1.0   3.0   5.0\nMannwhitneyuResult(statistic=2049.5, pvalue=6.903357391647117e-05)",
}

const COLUMNS = ['id', 'district', 'age', 'sex', 'brushing_twice', 'dmft']

export function buildCase41(lang: Lang): CaseDefinition {
  const T = TEXT[lang]
  return {
    id: '41',
    title: T.title,
    shortTitle: T.shortTitle,
    situation: T.situation,
    data: {
      fileName: 'case41_caries_dmft.csv',
      totalRows: 160,
      columns: COLUMNS,
      preview: generateCase41Rows(lang).slice(0, 15),
      errors: T.dataErrors,
      retryHint: T.retryHint,
      allFoundNote: T.allFoundNote,
      csv: () => toCsv(COLUMNS, generateCase41Rows(lang, false)),
    },
    variables: [
      { key: 'id', label: T.variables.id, expected: 'id' },
      { key: 'district', label: T.variables.district, expected: 'n', accepted: ['b'] },
      { key: 'age', label: T.variables.age, expected: 'q' },
      { key: 'sex', label: T.variables.sex, expected: 'n', accepted: ['b'] },
      { key: 'brush', label: T.variables.brush, expected: 'b', accepted: ['n'] },
      { key: 'dmft', label: T.variables.dmft, expected: 'q', accepted: ['o'] },
    ],
    outcome: 'dmft',
    method: { ...T.method, correct: 1 },
    code: {
      templates: {
        R: [
          'd <- read.csv("case41_caries_dmft.csv")',
          'f <- [0] ~ [1]',
          'aggregate(f, data = d, FUN = quantile, probs = c(0.25, 0.5, 0.75))',
          'wilcox.test(f, data = d, exact = FALSE)',
        ],
        Python: [
          'import pandas as pd',
          'from scipy.stats import mannwhitneyu',
          'd = pd.read_csv("case41_caries_dmft.csv")',
          'y, g = "[0]", "[1]"',
          'print(d.groupby(g)[y].quantile([0.25, 0.5, 0.75]).unstack())',
          'a, b = d.loc[d[g] == "A", y], d.loc[d[g] == "B", y]',
          'print(mannwhitneyu(a, b, alternative="two-sided"))',
        ],
      },
      blankAnswers: ['dmft', 'district'],
      freeRequired: [
        { source: '(wilcox|mannwhitneyu|ranksums)' }, { source: 'dmft' }, { source: 'district' },
      ],
      outputs: OUTPUTS,
      errors: T.errors,
      chart: { title: T.chartTitle, bars: [[T.bars[0], 35.0], [T.bars[1], 15.0]] },
    },
    interpretation: {
      checklist: [
        { label: T.checklist[0], pattern: PATTERNS.medians },
        { label: T.checklist[1], pattern: PATTERNS.test },
        { label: T.checklist[2], pattern: PATTERNS.direction },
        { label: T.checklist[3], pattern: PATTERNS.limitation },
      ],
    },
    aiTrap: { fragments: T.fragments, wrongIndex: 2, explanation: PATTERNS.aiTrap },
    debrief: T.debrief,
    tutor: { quick: T.tutor },
  }
}
