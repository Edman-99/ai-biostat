import type { Lang } from '@/api/types'
import type { CaseDefinition, Pattern } from '@/domain/cases/CaseDefinition'
import { int, rng } from '../shared/synthetic'
import { toCsv } from '@/domain/analysis/Dataset'

/**
 * Кейс 12 (ОП «Медицина»). Сахарный диабет 2 типа: связь ИМТ и HbA1c — корреляция Пирсона и простая линейная регрессия.
 * Вымышленный кейс (Claude, 26.11.2026) — нужна экспертиза (биостатистик + методист) и вычитка KZ.
 * Генерация: n = 150, seed 1212; bmi ~ N(30; 5), обрезка 20–42; hba1c = 4,2 + 0,13·bmi + N(0; 1), обрезка 5,8–12;
 * оба с одним знаком после запятой.
 * Эталон (scipy/statsmodels): r = 0,4703 (95% ДИ 0,3353–0,5863), t = 6,4826, df = 148, p = 1,263e-09;
 * наклон 0,1106 (95% ДИ 0,0769–0,1443), свободный член 4,7337; r² = 0,2212.
 * Доля HbA1c ≥ 7%: ИМТ < 25 — 12/23 (52,2%), 25–29,9 — 37/46 (80,4%), ≥ 30 — 76/81 (93,8%).
 */
const SEX: Record<Lang, { m: string; f: string }> = { ru: { m: 'М', f: 'Ж' }, kk: { m: 'Е', f: 'Ә' }, en: { m: 'M', f: 'F' } }

/** Нормальное распределение (Бокс–Мюллер) на том же воспроизводимом генераторе. */
function normal(R: () => number): number {
  const u = Math.max(R(), 1e-12), v = R()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}
const round1 = (x: number) => Math.round(x * 10) / 10
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

export function generateCase12Rows(lang: Lang = 'ru', dirty = true) {
  const R = rng(1212)
  const rows = Array.from({ length: 150 }, (_, i) => {
    const bmi = round1(clamp(30 + 5 * normal(R), 20, 42))
    const hba1c = round1(clamp(4.2 + 0.13 * bmi + 1.0 * normal(R), 5.8, 12))
    return {
      id: i + 1,
      age: int(R, 35, 75),
      sex: R() < 0.48 ? SEX[lang].m : SEX[lang].f,
      bmi,
      hba1c,
      on_insulin: R() < (hba1c > 9 ? 0.45 : 0.15) ? 1 : 0,
    }
  })
  if (!dirty) return rows
  // «грязь» для шага 2 (исходные значения: ИМТ 29,3; HbA1c 6,5%; возраст 44)
  rows[3].bmi = 293
  rows[8].hba1c = 48
  rows[11].age = -44
  return rows
}

const PATTERNS = {
  correlation: { source: '(r\\s*=|0[,.]47|коррел|correlat|положительн|оң\\s|positive|умеренн|орташа|moderate)', flags: 'i' },
  slope: { source: '(наклон|регресс|көлбеу|slope|regression|0[,.]11|на 1 кг|1 кг/м|per 1 kg|r²|r2|r\\^2|22\\s?%|0[,.]22)', flags: 'i' },
  test: { source: '(p\\s*[=<]|p-знач|p-мән|p-value|t\\s*=|6[,.]48|значим|маңызды|significan)', flags: 'i' },
  limitation: { source: '(причин|огранич|не доказ|одномомент|смешив|себеп|шектеу|дәлелде|бір сәттік|көлденең|caus|limit|not prove|cross-sectional|confound)', flags: 'i' },
  aiTrap: { source: '(r²|r2|r\\^2|r\\s*в квадрате|квадрат|детерминац|squared|determination|r-squared|\\b22\\s?%|0[,.]22)', flags: 'i' },
} satisfies Record<string, Pattern>

interface Text {
  title: string
  shortTitle: string
  situation: CaseDefinition['situation']
  dataErrors: Record<number, string>
  retryHint: string
  allFoundNote: string
  variables: Record<'id' | 'age' | 'sex' | 'bmi' | 'hba1c' | 'insulin', string>
  method: Omit<CaseDefinition['method'], 'correct'>
  errors: CaseDefinition['code']['errors']
  chartTitle: string
  bars: [string, string, string]
  checklist: [string, string, string, string]
  fragments: string[]
  debrief: CaseDefinition['debrief']
  tutor: CaseDefinition['tutor']['quick']
}

const TEXT: Record<Lang, Text> = {
  ru: {
    title: 'Сахарный диабет 2 типа: индекс массы тела и гликированный гемоглобин',
    shortTitle: 'ИМТ и HbA1c при диабете',
    situation: {
      paragraphs: [
        'Вы — врач-эндокринолог поликлиники Учебной территории. Готовится школа для пациентов с сахарным диабетом 2 типа, и заведующий просит оценить, насколько уровень гликированного гемоглобина (HbA1c) связан с индексом массы тела (ИМТ, body mass index, BMI) у пациентов кабинета.',
        'Проведено одномоментное исследование: у **150** пациентов с диабетом 2 типа в один визит измерены ИМТ (кг/м²) и HbA1c (%). Цель лечения для большинства пациентов — HbA1c < 7%.',
      ],
      goal: 'Что вы будете уметь после кейса: оценивать связь двух количественных переменных коэффициентом корреляции Пирсона (Pearson’s r), строить простую линейную регрессию, объяснять наклон и коэффициент детерминации r².',
    },
    dataErrors: {
      4: 'ИМТ 293 кг/м² — потеряна запятая (вероятно, 29,3)',
      9: 'HbA1c = 48 — значение в ммоль/моль (IFCC), а не в %; 48 ммоль/моль ≈ 6,5%',
      12: 'Возраст −44 года — ошибка знака',
    },
    retryHint: 'Проверьте правдоподобные пределы ИМТ и HbA1c, единицы измерения и знак чисел.',
    allFoundNote: 'Все три проблемы найдены. В анализе значения исправлены по медицинской карте (ИМТ 29,3; HbA1c 6,5%; возраст 44 года).',
    variables: {
      id: 'Номер пациента', age: 'Возраст, лет', sex: 'Пол', bmi: 'Индекс массы тела (ИМТ, BMI), кг/м²',
      hba1c: 'Гликированный гемоглобин (HbA1c), %', insulin: 'Получает инсулин (1 — да, 0 — нет)',
    },
    method: {
      question: 'Нужно оценить, связан ли уровень HbA1c с ИМТ и на сколько в среднем меняется HbA1c при изменении ИМТ. Какой метод подходит?',
      options: [
        't-критерий для независимых групп (разделить пациентов на ИМТ < 30 и ≥ 30)',
        'χ²-критерий для таблицы сопряжённости',
        'Корреляция Пирсона и простая линейная регрессия',
        'Парный t-критерий',
        'Логистическая регрессия',
      ],
      retryHint: 'Подумайте: какого типа обе переменные и нужно ли разбивать количественную переменную на группы?',
      failNote: 'Обе попытки использованы. Направление: связь двух количественных переменных оценивают коэффициентом корреляции Пирсона, а изменение исхода на единицу фактора — наклоном простой линейной регрессии. Разбиение ИМТ на группы теряет информацию. Метод отмечен в дебрифинге как зона роста.',
    },
    errors: {
      R: 'Error in cor.test.default(x, y): \'x\' и \'y\' должны иметь одинаковую длину — столбец не найден.',
      Python: 'KeyError: столбец не найден в таблице.',
    },
    chartTitle: 'Доля пациентов с HbA1c ≥ 7% по категориям ИМТ',
    bars: ['ИМТ < 25', 'ИМТ 25–29,9', 'ИМТ ≥ 30'],
    checklist: ['Коэффициент корреляции: направление и сила связи', 'Наклон регрессии или r² (доля объяснённой изменчивости)', 'Статистика и p-значение', 'Ограничение: одномоментный дизайн, связь не доказывает причину'],
    fragments: [
      'Между ИМТ и HbA1c выявлена положительная корреляция: r = 0,47; p < 0,001.',
      'r = 0,47 означает, что ИМТ объясняет 47% изменчивости HbA1c.',
      'При увеличении ИМТ на 1 кг/м² HbA1c в среднем выше на 0,11 процентного пункта (95% ДИ 0,08–0,14).',
      'Для уточнения стоит учесть возраст, длительность диабета и проводимую терапию.',
    ],
    debrief: {
      referenceConclusion: 'Эталонный вывод: между ИМТ и HbA1c выявлена положительная корреляция умеренной силы: r = 0,47 (95% ДИ 0,34–0,59; t = 6,48; df = 148; p < 0,001). По линейной регрессии при увеличении ИМТ на 1 кг/м² HbA1c в среднем выше на 0,11 процентного пункта (95% ДИ 0,08–0,14), то есть примерно на 1,1 п. п. на 10 кг/м²; ИМТ объясняет около 22% изменчивости HbA1c (r² = 0,22). Исследование одномоментное: связь не доказывает причину, а на HbA1c влияют и другие факторы (возраст, длительность диабета, терапия) — возможно смешивание.',
      typesRepeat: 'Типы переменных: две количественные переменные',
      methodSecondTryRepeat: 'Корреляция Пирсона и простая линейная регрессия',
      methodFailedRepeat: 'Связь двух количественных переменных: r и наклон регрессии',
      aiFound: 'Найдена ошибка ИИ: долю объяснённой изменчивости показывает r², а не r',
      aiMissed: 'Ошибка ИИ не найдена (фрагмент 2: долю объяснённой изменчивости показывает r² = 0,22, то есть 22%, а не r = 0,47)',
      aiRepeat: 'Коэффициент корреляции и коэффициент детерминации r²',
      disputeSteps: ['Шаг 7. Интерпретация', 'Шаг 8. Проверка ИИ', 'Шаг 5. Выбор метода'],
    },
    tutor: {
      1: ['Что показывает гликированный гемоглобин (HbA1c)?', 'Что такое одномоментное исследование?'],
      2: ['Какие значения ИМТ и HbA1c правдоподобны?', 'Чем HbA1c в % отличается от HbA1c в ммоль/моль?'],
      3: ['ИМТ — какой это тип переменной?', 'Что здесь исход, а что — фактор?'],
      5: ['Когда используют корреляцию Пирсона, а когда — Спирмена?', 'Почему не стоит разбивать количественную переменную на группы?'],
      6: ['Что делает функция cor.test() в R?', 'Как прочитать наклон линейной регрессии?'],
      9: ['Чем r отличается от r²?'],
      10: ['Как подготовиться к следующему кейсу?'],
    },
  },

  kk: {
    title: '2 типті қант диабеті: дене салмағының индексі және гликирленген гемоглобин',
    shortTitle: 'Диабеттегі ДСИ және HbA1c',
    situation: {
      paragraphs: [
        'Сіз — Оқу аумағындағы емхананың эндокринолог дәрігерісіз. 2 типті қант диабеті бар пациенттерге арналған мектеп дайындалып жатыр, меңгеруші кабинет пациенттеріндегі гликирленген гемоглобин (HbA1c) деңгейінің дене салмағының индексімен (ДСИ, body mass index, BMI) қаншалықты байланысты екенін бағалауды сұрайды.',
        'Бір сәттік (көлденең) зерттеу жүргізілді: 2 типті диабеті бар **150** пациентте бір қаралу кезінде ДСИ (кг/м²) және HbA1c (%) өлшенді. Пациенттердің көпшілігі үшін емдеу мақсаты — HbA1c < 7%.',
      ],
      goal: 'Кейстен кейін не істей аласыз: екі сандық айнымалы арасындағы байланысты Пирсон корреляция коэффициентімен (Pearson’s r) бағалау, қарапайым сызықтық регрессия құру, көлбеуді (slope) және детерминация коэффициентін r² түсіндіру.',
    },
    dataErrors: {
      4: 'ДСИ 293 кг/м² — үтір түсіп қалған (шамасы, 29,3)',
      9: 'HbA1c = 48 — мән % емес, ммоль/моль (IFCC) бірлігінде; 48 ммоль/моль ≈ 6,5%',
      12: 'Жасы −44 жыл — таңба қатесі',
    },
    retryHint: 'ДСИ мен HbA1c-тің ақылға қонымды шектерін, өлшем бірліктерін және сандардың таңбасын тексеріңіз.',
    allFoundNote: 'Үш мәселенің бәрі табылды. Талдауда мәндер медициналық карта бойынша түзетілді (ДСИ 29,3; HbA1c 6,5%; жасы 44).',
    variables: {
      id: 'Пациент нөмірі', age: 'Жасы, жыл', sex: 'Жынысы', bmi: 'Дене салмағының индексі (ДСИ, BMI), кг/м²',
      hba1c: 'Гликирленген гемоглобин (HbA1c), %', insulin: 'Инсулин алады (1 — иә, 0 — жоқ)',
    },
    method: {
      question: 'HbA1c деңгейі ДСИ-мен байланысты ма және ДСИ өзгергенде HbA1c орта есеппен қаншаға өзгеретінін бағалау керек. Қай әдіс сәйкес келеді?',
      options: [
        'Тәуелсіз топтарға арналған t-критерий (пациенттерді ДСИ < 30 және ≥ 30 деп бөлу)',
        'Түйіндес кестеге арналған χ²-критерий',
        'Пирсон корреляциясы және қарапайым сызықтық регрессия',
        'Жұптық t-критерий',
        'Логистикалық регрессия',
      ],
      retryHint: 'Ойланыңыз: екі айнымалы да қандай түрге жатады және сандық айнымалыны топтарға бөлу керек пе?',
      failNote: 'Екі әрекет те пайдаланылды. Бағыт: екі сандық айнымалы арасындағы байланыс Пирсон корреляция коэффициентімен, ал фактордың бір бірлігіне шаққандағы нәтиженің өзгерісі қарапайым сызықтық регрессияның көлбеуімен бағаланады. ДСИ-ді топтарға бөлу ақпаратты жоғалтады. Әдіс дебрифингте даму аймағы ретінде белгіленді.',
    },
    errors: {
      R: 'Error in cor.test.default(x, y): \'x\' пен \'y\' ұзындығы бірдей болуы керек — баған табылмады.',
      Python: 'KeyError: кестеде мұндай баған жоқ.',
    },
    chartTitle: 'ДСИ санаттары бойынша HbA1c ≥ 7% пациенттер үлесі',
    bars: ['ДСИ < 25', 'ДСИ 25–29,9', 'ДСИ ≥ 30'],
    checklist: ['Корреляция коэффициенті: байланыстың бағыты мен күші', 'Регрессия көлбеуі немесе r² (түсіндірілген өзгергіштік үлесі)', 'Статистика және p-мәні', 'Шектеу: бір сәттік дизайн, байланыс себепті дәлелдемейді'],
    fragments: [
      'ДСИ мен HbA1c арасында оң корреляция анықталды: r = 0,47; p < 0,001.',
      'r = 0,47 ДСИ HbA1c өзгергіштігінің 47%-ын түсіндіретінін білдіреді.',
      'ДСИ 1 кг/м²-ге артқанда HbA1c орта есеппен 0,11 пайыздық тармаққа жоғары (95% СА 0,08–0,14).',
      'Нақтылау үшін жасты, диабет ұзақтығын және жүргізіліп жатқан емді ескерген жөн.',
    ],
    debrief: {
      referenceConclusion: 'Эталон қорытынды: ДСИ мен HbA1c арасында орташа күштегі оң корреляция анықталды: r = 0,47 (95% СА 0,34–0,59; t = 6,48; df = 148; p < 0,001). Сызықтық регрессия бойынша ДСИ 1 кг/м²-ге артқанда HbA1c орта есеппен 0,11 пайыздық тармаққа жоғары (95% СА 0,08–0,14), яғни 10 кг/м²-ге шамамен 1,1 п. т.; ДСИ HbA1c өзгергіштігінің шамамен 22%-ын түсіндіреді (r² = 0,22). Зерттеу бір сәттік: байланыс себепті дәлелдемейді, HbA1c-ке басқа факторлар да әсер етеді (жас, диабет ұзақтығы, ем) — шатастырушы әсер болуы мүмкін.',
      typesRepeat: 'Айнымалылар түрлері: екі сандық айнымалы',
      methodSecondTryRepeat: 'Пирсон корреляциясы және қарапайым сызықтық регрессия',
      methodFailedRepeat: 'Екі сандық айнымалы байланысы: r және регрессия көлбеуі',
      aiFound: 'ЖИ қатесі табылды: түсіндірілген өзгергіштік үлесін r емес, r² көрсетеді',
      aiMissed: 'ЖИ қатесі табылмады (2-фрагмент: түсіндірілген өзгергіштік үлесін r = 0,47 емес, r² = 0,22, яғни 22% көрсетеді)',
      aiRepeat: 'Корреляция коэффициенті және детерминация коэффициенті r²',
      disputeSteps: ['7-қадам. Интерпретация', '8-қадам. ЖИ-ді тексеру', '5-қадам. Әдісті таңдау'],
    },
    tutor: {
      1: ['Гликирленген гемоглобин (HbA1c) нені көрсетеді?', 'Бір сәттік зерттеу деген не?'],
      2: ['ДСИ мен HbA1c-тің қандай мәндері ақылға қонымды?', '%-дағы HbA1c ммоль/мольдегі HbA1c-тен немен ерекшеленеді?'],
      3: ['ДСИ — айнымалының қай түрі?', 'Мұнда нәтиже (outcome) не, ал фактор не?'],
      5: ['Пирсон корреляциясы қашан, ал Спирмен қашан қолданылады?', 'Неге сандық айнымалыны топтарға бөлмеген жөн?'],
      6: ['R-дегі cor.test() функциясы не істейді?', 'Сызықтық регрессияның көлбеуін қалай оқиды?'],
      9: ['r мен r²-тің айырмашылығы неде?'],
      10: ['Келесі кейске қалай дайындалуға болады?'],
    },
  },

  en: {
    title: 'Type 2 diabetes: body mass index and glycated haemoglobin',
    shortTitle: 'BMI and HbA1c in diabetes',
    situation: {
      paragraphs: [
        'You are an endocrinologist at a polyclinic in the Training Territory. A school for patients with type 2 diabetes is being prepared, and the head of department asks you to assess how closely the glycated haemoglobin (HbA1c) level is associated with body mass index (BMI) among the patients of your clinic.',
        'A cross-sectional study was carried out: in **150** patients with type 2 diabetes, BMI (kg/m²) and HbA1c (%) were measured at a single visit. For most patients the treatment target is HbA1c < 7%.',
      ],
      goal: 'After this case you will be able to assess the association between two quantitative variables with Pearson’s correlation coefficient (Pearson’s r), fit a simple linear regression, and explain the slope and the coefficient of determination r².',
    },
    dataErrors: {
      4: 'BMI of 293 kg/m² — the decimal point is missing (probably 29.3)',
      9: 'HbA1c = 48 — the value is in mmol/mol (IFCC), not in %; 48 mmol/mol ≈ 6.5%',
      12: 'Age of −44 years — a sign error',
    },
    retryHint: 'Check plausible ranges of BMI and HbA1c, the units of measurement and the sign of the numbers.',
    allFoundNote: 'All three problems found. The values are corrected from the medical records in the analysis (BMI 29.3; HbA1c 6.5%; age 44 years).',
    variables: {
      id: 'Patient number', age: 'Age, years', sex: 'Sex', bmi: 'Body mass index (BMI), kg/m²',
      hba1c: 'Glycated haemoglobin (HbA1c), %', insulin: 'Receives insulin (1 — yes, 0 — no)',
    },
    method: {
      question: 'You need to assess whether HbA1c is associated with BMI and by how much HbA1c changes on average as BMI changes. Which method fits?',
      options: [
        'Independent-samples t-test (split patients into BMI < 30 and ≥ 30)',
        'χ² test for a contingency table',
        'Pearson correlation and simple linear regression',
        'Paired t-test',
        'Logistic regression',
      ],
      retryHint: 'Think: what type are both variables, and should a quantitative variable be split into groups?',
      failNote: 'Both attempts used. Direction: the association between two quantitative variables is assessed with Pearson’s correlation coefficient, and the change in the outcome per unit of the factor with the slope of a simple linear regression. Splitting BMI into groups loses information. The method is marked as an area for growth in the debriefing.',
    },
    errors: {
      R: 'Error in cor.test.default(x, y): \'x\' and \'y\' must have the same length — column not found.',
      Python: 'KeyError: column not found in the table.',
    },
    chartTitle: 'Proportion of patients with HbA1c ≥ 7% by BMI category',
    bars: ['BMI < 25', 'BMI 25–29.9', 'BMI ≥ 30'],
    checklist: ['Correlation coefficient: direction and strength of the association', 'Regression slope or r² (proportion of variability explained)', 'Statistic and p-value', 'Limitation: cross-sectional design, association does not prove cause'],
    fragments: [
      'A positive correlation was found between BMI and HbA1c: r = 0.47; p < 0.001.',
      'r = 0.47 means that BMI explains 47% of the variability in HbA1c.',
      'For each 1 kg/m² increase in BMI, HbA1c is on average 0.11 percentage points higher (95% CI 0.08–0.14).',
      'To refine this, age, duration of diabetes and current treatment should be taken into account.',
    ],
    debrief: {
      referenceConclusion: 'Reference conclusion: a moderate positive correlation was found between BMI and HbA1c: r = 0.47 (95% CI 0.34–0.59; t = 6.48; df = 148; p < 0.001). In the linear regression, each 1 kg/m² increase in BMI is associated with an HbA1c on average 0.11 percentage points higher (95% CI 0.08–0.14), i.e. about 1.1 points per 10 kg/m²; BMI explains about 22% of the variability in HbA1c (r² = 0.22). The study is cross-sectional: the association does not prove cause, and other factors also affect HbA1c (age, duration of diabetes, treatment) — confounding is possible.',
      typesRepeat: 'Variable types: two quantitative variables',
      methodSecondTryRepeat: 'Pearson correlation and simple linear regression',
      methodFailedRepeat: 'Association of two quantitative variables: r and the regression slope',
      aiFound: 'AI error found: the proportion of variability explained is given by r², not r',
      aiMissed: 'AI error not found (fragment 2: the proportion of variability explained is r² = 0.22, i.e. 22%, not r = 0.47)',
      aiRepeat: 'Correlation coefficient and coefficient of determination r²',
      disputeSteps: ['Step 7. Interpretation', 'Step 8. AI check', 'Step 5. Choice of method'],
    },
    tutor: {
      1: ['What does glycated haemoglobin (HbA1c) show?', 'What is a cross-sectional study?'],
      2: ['Which BMI and HbA1c values are plausible?', 'How does HbA1c in % differ from HbA1c in mmol/mol?'],
      3: ['What type of variable is BMI?', 'What is the outcome here, and what is the factor?'],
      5: ['When is Pearson correlation used and when Spearman?', 'Why shouldn’t a quantitative variable be split into groups?'],
      6: ['What does the cor.test() function do in R?', 'How do I read the slope of a linear regression?'],
      9: ['How does r differ from r²?'],
      10: ['How do I prepare for the next case?'],
    },
  },
}

// выводы сняты настоящим запуском в браузере (WebR 0.4.2 / Pyodide 0.26.4), 26.11.2026
const OUTPUTS: CaseDefinition['code']['outputs'] = {
  R: "\n\tPearson's product-moment correlation\n\ndata:  x and y\nt = 6.4826, df = 148, p-value = 1.263e-09\nalternative hypothesis: true correlation is not equal to 0\n95 percent confidence interval:\n 0.3352758 0.5863403\nsample estimates:\n      cor \n0.4702689 \n\n(Intercept)           x \n  4.7336877   0.1106087 \n                 2.5 %    97.5 %\n(Intercept) 3.69763907 5.7697363\nx           0.07689143 0.1443259\n[1] 0.2211529",
  Python: "PearsonRResult(statistic=0.47026891526922454, pvalue=1.2633676700871783e-09)\n0.110608663368376 4.733687704063543 0.22115285266849283\n0.07689142532635845 0.14432590141039356",
}

const COLUMNS = ['id', 'age', 'sex', 'bmi', 'hba1c', 'on_insulin']

export function buildCase12(lang: Lang): CaseDefinition {
  const T = TEXT[lang]
  return {
    id: '12',
    title: T.title,
    shortTitle: T.shortTitle,
    situation: T.situation,
    data: {
      fileName: 'case12_diabetes_bmi.csv',
      totalRows: 150,
      columns: COLUMNS,
      preview: generateCase12Rows(lang).slice(0, 15),
      errors: T.dataErrors,
      retryHint: T.retryHint,
      allFoundNote: T.allFoundNote,
      csv: () => toCsv(COLUMNS, generateCase12Rows(lang, false)),
    },
    variables: [
      { key: 'id', label: T.variables.id, expected: 'id' },
      { key: 'age', label: T.variables.age, expected: 'q' },
      { key: 'sex', label: T.variables.sex, expected: 'n', accepted: ['b'] },
      { key: 'bmi', label: T.variables.bmi, expected: 'q' },
      { key: 'hba1c', label: T.variables.hba1c, expected: 'q' },
      { key: 'insulin', label: T.variables.insulin, expected: 'b', accepted: ['n'] },
    ],
    outcome: 'hba1c',
    method: { ...T.method, correct: 2 },
    code: {
      templates: {
        R: [
          'd <- read.csv("case12_diabetes_bmi.csv")',
          'x <- d$[0]',
          'y <- d$[1]',
          'cor.test(x, y)',
          'm <- lm(y ~ x)',
          'print(coef(m))',
          'print(confint(m))',
          'summary(m)$r.squared',
        ],
        Python: [
          'import pandas as pd',
          'from scipy import stats',
          'd = pd.read_csv("case12_diabetes_bmi.csv")',
          'x, y = d["[0]"], d["[1]"]',
          'print(stats.pearsonr(x, y))',
          'm = stats.linregress(x, y)',
          'print(m.slope, m.intercept, m.rvalue ** 2)',
          'h = stats.t.ppf(0.975, len(x) - 2) * m.stderr',
          'print(m.slope - h, m.slope + h)',
        ],
      },
      blankAnswers: ['bmi', 'hba1c'],
      freeRequired: [
        { source: '(cor\\.test|cor\\(|pearsonr|linregress|lm\\(|ols|OLS|corr\\()' }, { source: 'bmi' }, { source: 'hba1c' },
      ],
      outputs: OUTPUTS,
      errors: T.errors,
      chart: { title: T.chartTitle, bars: [[T.bars[0], 52.2], [T.bars[1], 80.4], [T.bars[2], 93.8]] },
    },
    interpretation: {
      checklist: [
        { label: T.checklist[0], pattern: PATTERNS.correlation },
        { label: T.checklist[1], pattern: PATTERNS.slope },
        { label: T.checklist[2], pattern: PATTERNS.test },
        { label: T.checklist[3], pattern: PATTERNS.limitation },
      ],
    },
    aiTrap: { fragments: T.fragments, wrongIndex: 1, explanation: PATTERNS.aiTrap },
    debrief: T.debrief,
    tutor: { quick: T.tutor },
  }
}
