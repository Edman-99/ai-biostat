import type { Lang } from '@/api/types'
import type { CaseDefinition, Pattern } from '@/domain/cases/CaseDefinition'
import { int, rng, shuffledUnits } from '../shared/synthetic'
import { toCsv } from '@/domain/analysis/Dataset'

/**
 * Кейс 13 (ОП «Медицина»). Экспресс-тест на тропонин в приёмном отделении: диагностическая точность.
 * Вымышленный кейс (Claude, 26.11.2026) — нужна экспертиза.
 * Таблица rapid_test × mi (эталон — лабораторный высокочувствительный тропонин + ЭКГ), n = 200:
 *   TP (1,1) 45, FN (0,1) 5, FP (1,0) 15, TN (0,0) 135; распространённость инфаркта 25%.
 * Эталон (statsmodels proportion_confint method="beta" = Клоппер–Пирсон, как binom.test в R):
 *   чувствительность 90,0% (95% ДИ 78,2–96,7); специфичность 90,0% (84,0–94,3);
 *   PPV 75,0% (62,1–85,3); NPV 96,4% (91,9–98,8).
 */
const SEX: Record<Lang, { m: string; f: string }> = { ru: { m: 'М', f: 'Ж' }, kk: { m: 'Е', f: 'Ә' }, en: { m: 'M', f: 'F' } }

export function generateCase13Rows(lang: Lang = 'ru', dirty = true) {
  const R = rng(1313)
  const units = shuffledUnits<[number, number]>(R, [[[1, 1], 45], [[0, 1], 5], [[1, 0], 15], [[0, 0], 135]])
  const rows = units.map(([test, mi], i) => ({
    id: i + 1,
    age: mi ? int(R, 42, 85) : int(R, 30, 80),
    sex: R() < 0.58 ? SEX[lang].m : SEX[lang].f,
    chest_pain_hours: int(R, 1, 24),
    rapid_test: test,
    mi,
  }))
  if (!dirty) return rows
  // «грязь» для шага 2
  rows[2].rapid_test = 5
  rows[6].age = 290
  rows[10].chest_pain_hours = -3
  return rows
}

const PATTERNS = {
  sensSpec: { source: '(чувствит|специфич|сезімтал|ерекшел|sensitiv|specific)', flags: 'i' },
  predictive: { source: '(PPV|NPV|прогностич|болжамдық|predictive|96[,.]4)', flags: 'i' },
  clinical: { source: '(пропуст|пропущ|5 из 50|ложноотриц|не исключ|өткізіп|жалған теріс|50-ден 5|жоққа шығармайды|missed|false.negative|5 of 50|not rule out)', flags: 'i' },
  limitation: { source: '(распространённост|распространенност|претест|таралу|prevalence|pre-test|25\\s?%)', flags: 'i' },
  aiTrap: { source: '(PPV|прогностич|положительного результата|75\\s?%|распространённост|распространенност|претест|болжамдық|оң нәтиже|таралу|positive predictive|prevalence|pre-test)', flags: 'i' },
} satisfies Record<string, Pattern>

interface Text {
  title: string
  shortTitle: string
  situation: CaseDefinition['situation']
  dataErrors: Record<number, string>
  retryHint: string
  allFoundNote: string
  variables: Record<'id' | 'age' | 'sex' | 'hours' | 'test' | 'mi', string>
  method: Omit<CaseDefinition['method'], 'correct'>
  errors: CaseDefinition['code']['errors']
  chartTitle: string
  bars: [string, string, string, string]
  checklist: [string, string, string, string]
  fragments: string[]
  debrief: CaseDefinition['debrief']
  tutor: CaseDefinition['tutor']['quick']
}

const TEXT: Record<Lang, Text> = {
  ru: {
    title: 'Экспресс-тест на тропонин: диагностическая точность при подозрении на инфаркт миокарда',
    shortTitle: 'Экспресс-тест на тропонин',
    situation: {
      paragraphs: [
        'Вы — врач приёмного отделения многопрофильной больницы Учебной территории. В отделение закупили прикроватный экспресс-тест на тропонин: результат готов через 15 минут. Заведующий просит оценить, насколько тест точен, прежде чем использовать его для решений о пациентах с болью в груди.',
        'В исследование включены **200** пациентов с подозрением на инфаркт миокарда. Всем сделали экспресс-тест и эталонное исследование (reference standard): окончательный диагноз ставили по лабораторному высокочувствительному тропонину и ЭКГ. Результат экспресс-теста не влиял на эталонный диагноз.',
      ],
      goal: 'Что вы будете уметь после кейса: строить таблицу 2×2 «тест × эталон», рассчитывать чувствительность, специфичность, PPV и NPV с 95% ДИ и отличать чувствительность от прогностической ценности.',
    },
    dataErrors: {
      3: 'rapid_test = 5 — в бинарной переменной допустимы только 0 и 1',
      7: 'Возраст 290 лет — опечатка (вероятно, 29 или 90)',
      11: 'Отрицательное время от начала боли (−3 ч) — ошибка знака',
    },
    retryHint: 'Проверьте коды бинарных переменных, возраст и знак чисел.',
    allFoundNote: 'Все три проблемы найдены. В анализе значения исправлены по медицинской карте; на таблицу «тест × диагноз» они не влияют.',
    variables: {
      id: 'Номер пациента', age: 'Возраст, лет', sex: 'Пол', hours: 'Время от начала боли в груди, ч',
      test: 'Экспресс-тест на тропонин (1 — положительный, 0 — отрицательный)', mi: 'Инфаркт миокарда по эталону (1 — да, 0 — нет)',
    },
    method: {
      question: 'Нужно оценить, насколько правильно экспресс-тест распознаёт инфаркт миокарда по сравнению с эталонным диагнозом. Какой анализ подходит?',
      options: [
        'χ²-критерий для таблицы 2×2 — достаточно p-значения',
        'Показатели диагностической точности: чувствительность, специфичность, PPV и NPV с 95% ДИ',
        't-критерий для независимых групп по возрасту',
        'Корреляция Пирсона между результатом теста и диагнозом',
        'Критерий Мак-Немара',
      ],
      retryHint: 'Подумайте: вопрос о том, есть ли связь, или о том, как часто тест прав у больных и у здоровых?',
      failNote: 'Обе попытки использованы. Направление: точность диагностического теста описывают по таблице 2×2 «тест × эталон» — чувствительностью, специфичностью, PPV и NPV с 95% ДИ. p-значение не показывает, насколько тест точен. Метод отмечен в дебрифинге как зона роста.',
    },
    errors: {
      R: 'Error in tab["1", "1"]: subscript out of bounds — столбец не найден или в нём нет значений 0/1.',
      Python: 'KeyError: столбец не найден в таблице.',
    },
    chartTitle: 'Показатели диагностической точности, %',
    bars: ['Чувствительность', 'Специфичность', 'PPV', 'NPV'],
    checklist: ['Чувствительность и специфичность (с 95% ДИ)', 'Прогностическая ценность: PPV и NPV', 'Клиническая трактовка: пропущенные инфаркты, отрицательный тест не исключает инфаркт', 'Ограничение: PPV и NPV зависят от распространённости (25%)'],
    fragments: [
      'В выборке 200 пациентов с подозрением на инфаркт миокарда; по эталону инфаркт подтверждён у 50 (25%).',
      'Чувствительность экспресс-теста — 90,0% (95% ДИ 78,2–96,7), специфичность — 90,0% (95% ДИ 84,0–94,3).',
      'Значит, при положительном экспресс-тесте у пациента инфаркт миокарда с вероятностью 90%.',
      'Отрицательный тест не исключает инфаркт полностью: тест пропустил 5 из 50 инфарктов.',
    ],
    debrief: {
      referenceConclusion: 'Эталонный вывод: чувствительность экспресс-теста — 90,0% (95% ДИ 78,2–96,7), специфичность — 90,0% (95% ДИ 84,0–94,3). Прогностическая ценность положительного результата (PPV) — 75,0% (95% ДИ 62,1–85,3), отрицательного (NPV) — 96,4% (95% ДИ 91,9–98,8). Тест пропустил 5 из 50 инфарктов, поэтому отрицательный результат не исключает инфаркт полностью и требует повторного исследования. PPV и NPV зависят от распространённости инфаркта в выборке (25%): при другой претестовой вероятности они будут другими.',
      typesRepeat: 'Типы переменных: бинарные индексный тест и эталонный диагноз',
      methodSecondTryRepeat: 'Показатели диагностической точности по таблице 2×2',
      methodFailedRepeat: 'Чувствительность, специфичность, PPV и NPV',
      aiFound: 'Найдена ошибка ИИ: чувствительность перепутана с прогностической ценностью положительного результата (PPV)',
      aiMissed: 'Ошибка ИИ не найдена (фрагмент 3: вероятность инфаркта при положительном тесте — это PPV = 75%, а не чувствительность 90%; PPV зависит от распространённости)',
      aiRepeat: 'Чувствительность и прогностическая ценность',
      disputeSteps: ['Шаг 7. Интерпретация', 'Шаг 8. Проверка ИИ', 'Шаг 5. Метод'],
    },
    tutor: {
      1: ['Что такое эталонный тест (reference standard)?', 'Зачем нужен экспресс-тест, если есть лабораторный тропонин?'],
      2: ['Как найти невозможные значения в данных?', 'Почему в бинарной переменной не может быть значения 5?'],
      3: ['Результат теста (положительный/отрицательный) — какой это тип переменной?', 'Что здесь «состояние», которое тест должен распознать?'],
      5: ['Чем оценка точности теста отличается от проверки гипотезы?', 'Что такое таблица 2×2 «тест × эталон»?'],
      6: ['Как из таблицы 2×2 найти TP, FN, FP и TN?', 'Что делает binom.test() в R?'],
      9: ['Чем чувствительность отличается от PPV?', 'Почему PPV зависит от распространённости?'],
      10: ['Как подготовиться к следующему кейсу?'],
    },
  },

  kk: {
    title: 'Тропонинге экспресс-тест: миокард инфарктына күдік кезіндегі диагностикалық дәлдік',
    shortTitle: 'Тропонинге экспресс-тест',
    situation: {
      paragraphs: [
        'Сіз — Оқу аумағындағы көпбейінді аурухананың қабылдау бөлімінің дәрігерісіз. Бөлімге тропонинге төсек жанындағы экспресс-тест сатып алынды: нәтиже 15 минуттан кейін дайын. Бөлім меңгерушісі кеудесі ауыратын пациенттер туралы шешім қабылдауда қолданбас бұрын тесттің қаншалықты дәл екенін бағалауды сұрайды.',
        'Зерттеуге миокард инфарктына күдікті **200** пациент енгізілді. Барлығына экспресс-тест және эталондық зерттеу (reference standard) жасалды: түпкілікті диагноз зертханалық жоғары сезімтал тропонин мен ЭКГ бойынша қойылды. Экспресс-тест нәтижесі эталондық диагнозға әсер етпеді.',
      ],
      goal: 'Кейстен кейін не істей аласыз: «тест × эталон» 2×2 кестесін құру, сезімталдықты, ерекшелікті, PPV және NPV-ді 95% СА-мен есептеу және сезімталдықты болжамдық құндылықтан ажырату.',
    },
    dataErrors: {
      3: 'rapid_test = 5 — бинарлы айнымалыда тек 0 және 1 болуы мүмкін',
      7: 'Жасы 290 жыл — қате басылған (шамасы, 29 немесе 90)',
      11: 'Ауырсыну басталғаннан бергі теріс уақыт (−3 сағ) — таңба қатесі',
    },
    retryHint: 'Бинарлы айнымалылардың кодтарын, жасты және сандардың таңбасын тексеріңіз.',
    allFoundNote: 'Үш мәселенің бәрі табылды. Талдауда мәндер медициналық карта бойынша түзетілді; олар «тест × диагноз» кестесіне әсер етпейді.',
    variables: {
      id: 'Пациент нөмірі', age: 'Жасы, жыл', sex: 'Жынысы', hours: 'Кеуде ауыруы басталғаннан бергі уақыт, сағ',
      test: 'Тропонинге экспресс-тест (1 — оң, 0 — теріс)', mi: 'Эталон бойынша миокард инфарктысы (1 — иә, 0 — жоқ)',
    },
    method: {
      question: 'Экспресс-тест эталондық диагнозбен салыстырғанда миокард инфарктын қаншалықты дұрыс анықтайтынын бағалау керек. Қай талдау сәйкес келеді?',
      options: [
        '2×2 кестесіне χ²-критерий — p-мәні жеткілікті',
        'Диагностикалық дәлдік көрсеткіштері: сезімталдық, ерекшелік, PPV және NPV 95% СА-мен',
        'Жас бойынша тәуелсіз топтарға арналған t-критерий',
        'Тест нәтижесі мен диагноз арасындағы Пирсон корреляциясы',
        'Мак-Немар критерийі',
      ],
      retryHint: 'Ойланыңыз: сұрақ байланыс бар-жоғы туралы ма, әлде тест науқастарда және сауларда қаншалықты жиі дұрыс екені туралы ма?',
      failNote: 'Екі әрекет те пайдаланылды. Бағыт: диагностикалық тесттің дәлдігі «тест × эталон» 2×2 кестесі бойынша сипатталады — сезімталдық, ерекшелік, PPV және NPV 95% СА-мен. p-мәні тесттің қаншалықты дәл екенін көрсетпейді. Әдіс дебрифингте даму аймағы ретінде белгіленді.',
    },
    errors: {
      R: 'Error in tab["1", "1"]: subscript out of bounds — баған табылмады немесе онда 0/1 мәндері жоқ.',
      Python: 'KeyError: кестеде мұндай баған жоқ.',
    },
    chartTitle: 'Диагностикалық дәлдік көрсеткіштері, %',
    bars: ['Сезімталдық', 'Ерекшелік', 'PPV', 'NPV'],
    checklist: ['Сезімталдық және ерекшелік (95% СА-мен)', 'Болжамдық құндылық: PPV және NPV', 'Клиникалық түсіндіру: өткізіп алынған инфаркттар, теріс тест инфарктты жоққа шығармайды', 'Шектеу: PPV және NPV таралуға тәуелді (25%)'],
    fragments: [
      'Іріктемеде миокард инфарктына күдікті 200 пациент бар; эталон бойынша инфаркт 50 пациентте (25%) расталды.',
      'Экспресс-тесттің сезімталдығы — 90,0% (95% СА 78,2–96,7), ерекшелігі — 90,0% (95% СА 84,0–94,3).',
      'Демек, экспресс-тест оң болса, пациентте миокард инфарктысы 90% ықтималдықпен бар.',
      'Теріс тест инфарктты толық жоққа шығармайды: тест 50 инфаркттың 5-ін өткізіп алды.',
    ],
    debrief: {
      referenceConclusion: 'Эталон қорытынды: экспресс-тесттің сезімталдығы — 90,0% (95% СА 78,2–96,7), ерекшелігі — 90,0% (95% СА 84,0–94,3). Оң нәтиженің болжамдық құндылығы (PPV) — 75,0% (95% СА 62,1–85,3), теріс нәтиженікі (NPV) — 96,4% (95% СА 91,9–98,8). Тест 50 инфаркттың 5-ін өткізіп алды, сондықтан теріс нәтиже инфарктты толық жоққа шығармайды және қайта тексеруді қажет етеді. PPV және NPV іріктемедегі инфаркттың таралуына (25%) тәуелді: басқа претесттік ықтималдықта олар басқаша болады.',
      typesRepeat: 'Айнымалылар түрлері: бинарлы индекстік тест және эталондық диагноз',
      methodSecondTryRepeat: '2×2 кестесі бойынша диагностикалық дәлдік көрсеткіштері',
      methodFailedRepeat: 'Сезімталдық, ерекшелік, PPV және NPV',
      aiFound: 'ЖИ қатесі табылды: сезімталдық оң нәтиженің болжамдық құндылығымен (PPV) шатастырылды',
      aiMissed: 'ЖИ қатесі табылмады (3-фрагмент: оң тест кезіндегі инфаркт ықтималдығы — бұл PPV = 75%, сезімталдық 90% емес; PPV таралуға тәуелді)',
      aiRepeat: 'Сезімталдық және болжамдық құндылық',
      disputeSteps: ['7-қадам. Интерпретация', '8-қадам. ЖИ-ді тексеру', '5-қадам. Әдіс'],
    },
    tutor: {
      1: ['Эталондық тест (reference standard) деген не?', 'Зертханалық тропонин болса, экспресс-тест не үшін керек?'],
      2: ['Деректердегі мүмкін емес мәндерді қалай табуға болады?', 'Неге бинарлы айнымалыда 5 мәні болмауы керек?'],
      3: ['Тест нәтижесі (оң/теріс) — айнымалының қай түрі?', 'Тест анықтауы тиіс «жағдай» мұнда не?'],
      5: ['Тест дәлдігін бағалау гипотезаны тексеруден немен ерекшеленеді?', '«Тест × эталон» 2×2 кестесі деген не?'],
      6: ['2×2 кестесінен TP, FN, FP және TN қалай табылады?', 'R-дегі binom.test() не істейді?'],
      9: ['Сезімталдық PPV-ден немен ерекшеленеді?', 'Неге PPV таралуға тәуелді?'],
      10: ['Келесі кейске қалай дайындалуға болады?'],
    },
  },

  en: {
    title: 'Rapid troponin test: diagnostic accuracy in suspected myocardial infarction',
    shortTitle: 'Rapid troponin test',
    situation: {
      paragraphs: [
        'You are an emergency department physician at a multi-specialty hospital in the Training Territory. The department has purchased a point-of-care rapid troponin test with results in 15 minutes. Before it is used for decisions about patients with chest pain, the head of the department asks you to assess how accurate the test is.',
        'The study included **200** patients with suspected myocardial infarction. All had the rapid test and the reference standard: the final diagnosis was based on laboratory high-sensitivity troponin and ECG. The rapid test result did not influence the reference diagnosis.',
      ],
      goal: 'After this case you will be able to build a 2×2 “test × reference” table, calculate sensitivity, specificity, PPV and NPV with 95% CIs, and tell sensitivity from predictive value.',
    },
    dataErrors: {
      3: 'rapid_test = 5 — only 0 and 1 are allowed in a binary variable',
      7: 'Age of 290 years — a typo (probably 29 or 90)',
      11: 'Negative time since pain onset (−3 h) — a sign error',
    },
    retryHint: 'Check the codes of the binary variables, age and the sign of the numbers.',
    allFoundNote: 'All three problems found. The values are corrected from the medical records in the analysis; they do not affect the “test × diagnosis” table.',
    variables: {
      id: 'Patient number', age: 'Age, years', sex: 'Sex', hours: 'Time since chest pain onset, h',
      test: 'Rapid troponin test (1 — positive, 0 — negative)', mi: 'Myocardial infarction by reference standard (1 — yes, 0 — no)',
    },
    method: {
      question: 'You need to assess how correctly the rapid test identifies myocardial infarction compared with the reference diagnosis. Which analysis fits?',
      options: [
        'χ² test for the 2×2 table — the p-value is enough',
        'Diagnostic accuracy measures: sensitivity, specificity, PPV and NPV with 95% CIs',
        'Independent-samples t-test on age',
        'Pearson correlation between the test result and the diagnosis',
        "McNemar's test",
      ],
      retryHint: 'Think: is the question whether there is an association, or how often the test is right in people with and without the disease?',
      failNote: 'Both attempts used. Direction: the accuracy of a diagnostic test is described from the 2×2 “test × reference” table — sensitivity, specificity, PPV and NPV with 95% CIs. A p-value does not show how accurate a test is. The method is marked as an area for growth in the debriefing.',
    },
    errors: {
      R: 'Error in tab["1", "1"]: subscript out of bounds — column not found or it has no 0/1 values.',
      Python: 'KeyError: column not found in the table.',
    },
    chartTitle: 'Diagnostic accuracy measures, %',
    bars: ['Sensitivity', 'Specificity', 'PPV', 'NPV'],
    checklist: ['Sensitivity and specificity (with 95% CIs)', 'Predictive values: PPV and NPV', 'Clinical meaning: missed infarctions, a negative test does not rule out infarction', 'Limitation: PPV and NPV depend on prevalence (25%)'],
    fragments: [
      'The sample includes 200 patients with suspected myocardial infarction; the reference standard confirmed infarction in 50 (25%).',
      'The sensitivity of the rapid test is 90.0% (95% CI 78.2–96.7) and the specificity is 90.0% (95% CI 84.0–94.3).',
      'Therefore, a patient with a positive rapid test has myocardial infarction with a probability of 90%.',
      'A negative test does not fully rule out infarction: the test missed 5 of 50 infarctions.',
    ],
    debrief: {
      referenceConclusion: 'Reference conclusion: the sensitivity of the rapid test is 90.0% (95% CI 78.2–96.7) and the specificity is 90.0% (95% CI 84.0–94.3). The positive predictive value (PPV) is 75.0% (95% CI 62.1–85.3) and the negative predictive value (NPV) is 96.4% (95% CI 91.9–98.8). The test missed 5 of 50 infarctions, so a negative result does not rule out infarction completely and needs repeat testing. PPV and NPV depend on the prevalence of infarction in this sample (25%): with a different pre-test probability they will differ.',
      typesRepeat: 'Variable types: binary index test and reference diagnosis',
      methodSecondTryRepeat: 'Diagnostic accuracy measures from the 2×2 table',
      methodFailedRepeat: 'Sensitivity, specificity, PPV and NPV',
      aiFound: 'AI error found: sensitivity was confused with the positive predictive value (PPV)',
      aiMissed: 'AI error not found (fragment 3: the probability of infarction after a positive test is the PPV = 75%, not the sensitivity of 90%; PPV depends on prevalence)',
      aiRepeat: 'Sensitivity and predictive value',
      disputeSteps: ['Step 7. Interpretation', 'Step 8. AI check', 'Step 5. Method'],
    },
    tutor: {
      1: ['What is a reference standard?', 'Why do we need a rapid test if laboratory troponin exists?'],
      2: ['How do I find impossible values in the data?', 'Why can’t a binary variable have the value 5?'],
      3: ['What type of variable is the test result (positive/negative)?', 'What is the “condition” the test has to detect here?'],
      5: ['How is assessing test accuracy different from testing a hypothesis?', 'What is a 2×2 “test × reference” table?'],
      6: ['How do I get TP, FN, FP and TN from the 2×2 table?', 'What does binom.test() do in R?'],
      9: ['How does sensitivity differ from PPV?', 'Why does PPV depend on prevalence?'],
      10: ['How do I prepare for the next case?'],
    },
  },
}

// выводы сняты настоящим запуском в браузере (WebR 0.4.2 / Pyodide 0.26.4), 26.11.2026
const OUTPUTS: CaseDefinition['code']['outputs'] = {
  R: "    mi\ntest   0   1\n   0 135   5\n   1  15  45\n       est lower upper\nsens 0.900 0.782 0.967\nspec 0.900 0.840 0.943\nPPV  0.750 0.621 0.853\nNPV  0.964 0.919 0.988",
  Python: "mi            0   1\nrapid_test         \n0           135   5\n1            15  45\nsens 0.9 0.782 0.967\nspec 0.9 0.84 0.943\nPPV 0.75 0.621 0.853\nNPV 0.964 0.919 0.988",
}

const COLUMNS = ['id', 'age', 'sex', 'chest_pain_hours', 'rapid_test', 'mi']

export function buildCase13(lang: Lang): CaseDefinition {
  const T = TEXT[lang]
  return {
    id: '13',
    title: T.title,
    shortTitle: T.shortTitle,
    situation: T.situation,
    data: {
      fileName: 'case13_troponin.csv',
      totalRows: 200,
      columns: COLUMNS,
      preview: generateCase13Rows(lang).slice(0, 15),
      errors: T.dataErrors,
      retryHint: T.retryHint,
      allFoundNote: T.allFoundNote,
      csv: () => toCsv(COLUMNS, generateCase13Rows(lang, false)),
    },
    variables: [
      { key: 'id', label: T.variables.id, expected: 'id' },
      { key: 'age', label: T.variables.age, expected: 'q' },
      { key: 'sex', label: T.variables.sex, expected: 'n', accepted: ['b'] },
      { key: 'hours', label: T.variables.hours, expected: 'q' },
      { key: 'test', label: T.variables.test, expected: 'b', accepted: ['n'] },
      { key: 'mi', label: T.variables.mi, expected: 'b', accepted: ['n'] },
    ],
    outcome: 'mi',
    method: { ...T.method, correct: 1 },
    code: {
      templates: {
        R: [
          'd <- read.csv("case13_troponin.csv")',
          'tab <- table(test = d$[0], mi = d$[1])',
          'print(tab)',
          'TP <- tab["1", "1"]; FN <- tab["0", "1"]; FP <- tab["1", "0"]; TN <- tab["0", "0"]',
          'acc <- function(k, n) { ci <- binom.test(k, n)$conf.int; round(c(est = k / n, lower = min(ci), upper = max(ci)), 3) }',
          'rbind(sens = acc(TP, TP + FN), spec = acc(TN, TN + FP), PPV = acc(TP, TP + FP), NPV = acc(TN, TN + FN))',
        ],
        Python: [
          'import pandas as pd',
          'from statsmodels.stats.proportion import proportion_confint',
          'd = pd.read_csv("case13_troponin.csv")',
          'tab = pd.crosstab(d["[0]"], d["[1]"])',
          'print(tab)',
          'TP, FN, FP, TN = tab.loc[1, 1], tab.loc[0, 1], tab.loc[1, 0], tab.loc[0, 0]',
          'for name, k, n in [("sens", TP, TP + FN), ("spec", TN, TN + FP), ("PPV", TP, TP + FP), ("NPV", TN, TN + FN)]:',
          '    lo, hi = proportion_confint(k, n, method="beta")',
          '    print(name, round(k / n, 3), round(lo, 3), round(hi, 3))',
        ],
      },
      blankAnswers: ['rapid_test', 'mi'],
      freeRequired: [
        { source: '(binom\\.test|proportion_confint|sensitiv|sens\\b|TP)' }, { source: 'rapid_test' }, { source: '\\bmi\\b' },
      ],
      outputs: OUTPUTS,
      errors: T.errors,
      chart: { title: T.chartTitle, bars: [[T.bars[0], 90], [T.bars[1], 90], [T.bars[2], 75], [T.bars[3], 96.4]] },
    },
    interpretation: {
      checklist: [
        { label: T.checklist[0], pattern: PATTERNS.sensSpec },
        { label: T.checklist[1], pattern: PATTERNS.predictive },
        { label: T.checklist[2], pattern: PATTERNS.clinical },
        { label: T.checklist[3], pattern: PATTERNS.limitation },
      ],
    },
    aiTrap: { fragments: T.fragments, wrongIndex: 2, explanation: PATTERNS.aiTrap },
    debrief: T.debrief,
    tutor: { quick: T.tutor },
  }
}
