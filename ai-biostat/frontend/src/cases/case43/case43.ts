import type { Lang } from '@/api/types'
import type { CaseDefinition, Pattern } from '@/domain/cases/CaseDefinition'
import { int, rng, shuffledUnits } from '../shared/synthetic'
import { toCsv } from '@/domain/analysis/Dataset'

/**
 * Кейс 43 (ОП «Стоматология»). Курение и хронический пародонтит: одномоментное исследование.
 * χ²-критерий для таблицы 2×2 и отношение шансов (логистическая регрессия, Wald 95% ДИ).
 * Вымышленный кейс (Claude, 26.11.2026) — нужна экспертиза.
 * Таблица smoker × periodontitis = (1,1) 42, (1,0) 28, (0,1) 39, (0,0) 91; курящих 70, некурящих 130, n = 200.
 * Эталон (scipy/statsmodels): распространённость 60,0% vs 30,0% (отношение распространённостей 2,0);
 * χ² = 16,9935 (без поправки), p = 3,75e-05; ОШ = 3,5 (95% ДИ 1,9060–6,4271).
 * Ловушка ИИ: ОШ 3,5 выдано за «в 3,5 раза чаще» — при частом исходе ОШ завышает отношение распространённостей.
 */
const SEX: Record<Lang, { m: string; f: string }> = { ru: { m: 'М', f: 'Ж' }, kk: { m: 'Е', f: 'Ә' }, en: { m: 'M', f: 'F' } }

export function generateCase43Rows(lang: Lang = 'ru', dirty = true) {
  const R = rng(4343)
  const units = shuffledUnits<[number, number]>(R, [[[1, 1], 42], [[1, 0], 28], [[0, 1], 39], [[0, 0], 91]])
  const rows = units.map(([smoker, perio], i) => ({
    id: i + 1,
    age: perio ? int(R, 35, 65) : int(R, 25, 60),
    sex: R() < 0.5 ? SEX[lang].m : SEX[lang].f,
    smoker,
    cigarettes_day: smoker ? int(R, 3, 30) : 0,
    bleeding_index: perio ? int(R, 35, 90) : int(R, 5, 45),
    periodontitis: perio,
  }))
  if (!dirty) return rows
  // «грязь» для шага 2
  rows[3].cigarettes_day = 20      // некурящий (smoker = 0) с 20 сигаретами в день
  rows[5].age = 360
  rows[9].periodontitis = 3
  return rows
}

const PATTERNS = {
  shares: { source: '(\\d{2}[,.]?\\d?\\s?%)|доля|доли|процент|частот|распространённост|распространенност|үлес|пайыз|жиілі|таралу|proportion|percent|prevalence|frequency', flags: 'i' },
  test: { source: '(χ|хи|chi|17[,.]0|16[,.]99|p\\s*[=<])', flags: 'i' },
  // без флага i: иначе «OR» совпадёт с английским словом «or»
  or: { source: '(ОШ|МҚ|[Оо]тношени[ея] шансов|[Шш]анс|[Oo]dds|[Мм]үмкіндік|\\bOR\\b|3[,.]5)' },
  limitation: { source: '(одномомент|поперечн|cross-?sectional|бір сәттік|последовательн|временн|temporal|причин|огранич|не доказ|наблюдат|смешив|confound|себеп|шектеу|дәлелде|бақылау|шатастыр|caus|limit|not prove|observational)', flags: 'i' },
  // без флага i: «OR»/«PR» иначе совпадут с частью английских слов; одно «чаще» не засчитывается
  aiTrap: { source: '([Шш]анс|[Oo]dds|[Мм]үмкіндік|ОШ|МҚ|\\bOR\\b|\\bPR\\b|[Рр]аспространённост|[Рр]аспространенност|[Тт]аралу|[Pp]revalence|2 раза|[Вв]двое|2 есе|екі есе|[Tt]wice|two times|2-fold|60\\s?%|[Чч]аст(ый|ом|ого|ым) исход|[Cc]ommon outcome|[Жж]иі кездес|[Зз]авыша|[Oo]verestimat|асыра)' },
} satisfies Record<string, Pattern>

interface Text {
  title: string
  shortTitle: string
  situation: CaseDefinition['situation']
  dataErrors: Record<number, string>
  retryHint: string
  allFoundNote: string
  variables: Record<'id' | 'age' | 'sex' | 'smoker' | 'cig' | 'bleeding' | 'perio', string>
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
    title: 'Курение и хронический пародонтит: одномоментное исследование',
    shortTitle: 'Курение и пародонтит',
    situation: {
      paragraphs: [
        'Вы — врач-пародонтолог стоматологической клиники Учебной территории. Клиника готовит программу помощи в отказе от курения для своих пациентов. Чтобы обосновать её на врачебном совете, нужно оценить, насколько хронический пародонтит (periodontitis) чаще встречается у курящих.',
        'Проведено одномоментное исследование (cross-sectional study): за два месяца обследованы **200** взрослых пациентов, обратившихся на профилактический осмотр. Курение отмечено со слов пациента, пародонтит диагностирован по клиническим и рентгенологическим критериям.',
      ],
      goal: 'Что вы будете уметь после кейса: сравнивать распространённость бинарного исхода в двух группах χ²-критерием, рассчитывать отношение шансов (odds ratio, OR) с 95% ДИ и не путать отношение шансов с отношением распространённостей.',
    },
    dataErrors: {
      4: 'smoker = 0, но cigarettes_day = 20 — некурящий не может выкуривать 20 сигарет в день (противоречие между столбцами)',
      6: 'Возраст 360 лет — опечатка (вероятно, 36)',
      10: 'periodontitis = 3 — в бинарной переменной допустимы только 0 и 1',
    },
    retryHint: 'Проверьте возраст, коды бинарных переменных и согласованность столбцов smoker и cigarettes_day.',
    allFoundNote: 'Все три проблемы найдены. В анализе значения исправлены по амбулаторной карте; на итог по курению и пародонтиту они не влияют.',
    variables: {
      id: 'Номер пациента', age: 'Возраст, лет', sex: 'Пол', smoker: 'Курение (1 — да, 0 — нет)',
      cig: 'Сигарет в день', bleeding: 'Индекс кровоточивости дёсен, %', perio: 'Хронический пародонтит (1 — да, 0 — нет)',
    },
    method: {
      question: 'Нужно сравнить распространённость хронического пародонтита у курящих и некурящих пациентов и оценить силу связи. Какой метод подходит?',
      options: ['χ²-критерий для таблицы 2×2 и отношение шансов (OR) с 95% ДИ', 't-критерий для независимых групп по возрасту', 'U-критерий Манна–Уитни по числу сигарет в день', 'Критерий Мак-Немара', 'Корреляция Пирсона между курением и индексом кровоточивости'],
      retryHint: 'Подумайте: какого типа исход и фактор, сколько групп и независимы ли они?',
      failNote: 'Обе попытки использованы. Направление: связь двух бинарных переменных в независимых группах проверяют χ²-критерием для таблицы 2×2, а силу связи описывают отношением шансов с 95% ДИ. Метод отмечен в дебрифинге как зона роста.',
    },
    errors: {
      R: 'Error in table(...): все аргументы должны иметь одинаковую длину — столбец не найден.',
      Python: 'KeyError: столбец не найден в таблице.',
    },
    chartTitle: 'Распространённость хронического пародонтита, %',
    bars: ['Курящие', 'Некурящие'],
    checklist: ['Распространённость пародонтита в обеих группах', 'Отношение шансов (OR) и его 95% ДИ', 'Статистика χ² и p-значение', 'Ограничение: одномоментный дизайн, причина не доказана, возможны смешивающие факторы'],
    fragments: [
      'Хронический пародонтит выявлен у 60,0% курящих и у 30,0% некурящих пациентов.',
      'χ² = 17,0; p < 0,001; отношение шансов (OR) = 3,5 (95% ДИ 1,9–6,4).',
      'Значит, у курящих пародонтит встречается в 3,5 раза чаще, чем у некурящих.',
      'Для уточнения связи стоит учесть возраст пациентов и гигиену полости рта.',
    ],
    debrief: {
      referenceConclusion: 'Эталонный вывод: хронический пародонтит выявлен у 60,0% курящих (42 из 70) и у 30,0% некурящих пациентов (39 из 130). Связь статистически значима (χ² = 17,0; p < 0,001). Отношение шансов (odds ratio, OR) = 3,5 (95% ДИ 1,9–6,4); при этом распространённость у курящих выше в 2 раза — при частом исходе OR завышает отношение распространённостей. Исследование одномоментное: нельзя установить последовательность во времени и доказать причину; возможны смешивающие факторы (возраст, гигиена полости рта).',
      typesRepeat: 'Типы переменных: бинарные исход и фактор, количественные возраст и число сигарет',
      methodSecondTryRepeat: 'χ²-критерий и отношение шансов для таблицы 2×2',
      methodFailedRepeat: 'Выбор метода для двух бинарных переменных',
      aiFound: 'Найдена ошибка ИИ: отношение шансов выдано за «во столько раз чаще»',
      aiMissed: 'Ошибка ИИ не найдена (фрагмент 3: отношение шансов 3,5 ≠ «в 3,5 раза чаще»; распространённость выше в 2 раза — 60% против 30%)',
      aiRepeat: 'Отношение шансов и отношение распространённостей при частом исходе',
      disputeSteps: ['Шаг 7. Интерпретация', 'Шаг 8. Проверка ИИ', 'Шаг 5. Выбор метода'],
    },
    tutor: {
      1: ['Что такое одномоментное исследование?', 'Как курение влияет на ткани пародонта?'],
      2: ['Как найти противоречия между столбцами?', 'Почему в бинарной переменной не может быть значения 3?'],
      3: ['Курение (да/нет) — какой это тип переменной?', 'Что здесь исход, а что — фактор?'],
      5: ['Когда применяют χ²-критерий?', 'Что показывает отношение шансов?'],
      6: ['Что делает функция glm() с family = binomial в R?', 'Как получить OR и 95% ДИ из логистической регрессии?'],
      9: ['Чем отношение шансов отличается от отношения распространённостей?'],
      10: ['Как подготовиться к следующему кейсу?'],
    },
  },

  kk: {
    title: 'Темекі шегу және созылмалы пародонтит: бір сәттік зерттеу',
    shortTitle: 'Темекі шегу және пародонтит',
    situation: {
      paragraphs: [
        'Сіз — Оқу аумағындағы стоматологиялық клиниканың дәрігер-пародонтологысыз. Клиника пациенттерге темекіден бас тартуға көмектесетін бағдарлама дайындап жатыр. Оны дәрігерлер кеңесінде негіздеу үшін созылмалы пародонтиттің (periodontitis) темекі шегетіндерде қаншалықты жиі кездесетінін бағалау керек.',
        'Бір сәттік зерттеу (cross-sectional study) жүргізілді: екі ай ішінде профилактикалық тексеруге келген **200** ересек пациент қаралды. Темекі шегу пациенттің сөзінен белгіленді, пародонтит клиникалық және рентгенологиялық белгілер бойынша анықталды.',
      ],
      goal: 'Кейстен кейін не істей аласыз: екі топтағы бинарлы нәтиженің таралуын χ²-критерийімен салыстыру, мүмкіндіктер қатынасын (odds ratio, OR) 95% СА-мен есептеу және мүмкіндіктер қатынасын таралу қатынасымен шатастырмау.',
    },
    dataErrors: {
      4: 'smoker = 0, бірақ cigarettes_day = 20 — темекі шекпейтін адам күніне 20 темекі тарта алмайды (бағандар арасындағы қайшылық)',
      6: 'Жасы 360 жыл — қате басылған (шамасы, 36)',
      10: 'periodontitis = 3 — бинарлы айнымалыда тек 0 және 1 болуы мүмкін',
    },
    retryHint: 'Жасты, бинарлы айнымалылардың кодтарын және smoker мен cigarettes_day бағандарының үйлесімін тексеріңіз.',
    allFoundNote: 'Үш мәселенің бәрі табылды. Талдауда мәндер амбулаториялық карта бойынша түзетілді; олар темекі шегу мен пародонтит бойынша қорытындыға әсер етпейді.',
    variables: {
      id: 'Пациент нөмірі', age: 'Жасы, жыл', sex: 'Жынысы', smoker: 'Темекі шегу (1 — иә, 0 — жоқ)',
      cig: 'Күніне темекі саны', bleeding: 'Қызыл иектің қанағыштық индексі, %', perio: 'Созылмалы пародонтит (1 — иә, 0 — жоқ)',
    },
    method: {
      question: 'Темекі шегетін және шекпейтін пациенттердегі созылмалы пародонтиттің таралуын салыстырып, байланыс күшін бағалау керек. Қай әдіс сәйкес келеді?',
      options: ['2×2 кестесіне χ²-критерий және 95% СА-мен мүмкіндіктер қатынасы (OR)', 'Жас бойынша тәуелсіз топтарға арналған t-критерий', 'Күніне темекі саны бойынша Манн–Уитни U-критерийі', 'Мак-Немар критерийі', 'Темекі шегу мен қанағыштық индексі арасындағы Пирсон корреляциясы'],
      retryHint: 'Ойланыңыз: нәтиже мен фактор қандай түрде, қанша топ және олар тәуелсіз бе?',
      failNote: 'Екі әрекет те пайдаланылды. Бағыт: тәуелсіз топтардағы екі бинарлы айнымалының байланысы 2×2 кестесіне χ²-критерийімен тексеріледі, ал байланыс күші 95% СА-мен мүмкіндіктер қатынасы арқылы сипатталады. Әдіс дебрифингте даму аймағы ретінде белгіленді.',
    },
    errors: {
      R: 'Error in table(...): барлық аргументтердің ұзындығы бірдей болуы керек — баған табылмады.',
      Python: 'KeyError: кестеде мұндай баған жоқ.',
    },
    chartTitle: 'Созылмалы пародонтиттің таралуы, %',
    bars: ['Темекі шегетіндер', 'Темекі шекпейтіндер'],
    checklist: ['Екі топтағы пародонтиттің таралуы', 'Мүмкіндіктер қатынасы (OR) және оның 95% СА', 'χ² статистикасы және p-мәні', 'Шектеу: бір сәттік дизайн, себеп дәлелденбеген, шатастырушы факторлар болуы мүмкін'],
    fragments: [
      'Созылмалы пародонтит темекі шегетіндердің 60,0%-ында және шекпейтіндердің 30,0%-ында анықталды.',
      'χ² = 17,0; p < 0,001; мүмкіндіктер қатынасы (OR) = 3,5 (95% СА 1,9–6,4).',
      'Демек, темекі шегетіндерде пародонтит шекпейтіндерге қарағанда 3,5 есе жиі кездеседі.',
      'Байланысты нақтылау үшін пациенттердің жасы мен ауыз қуысының гигиенасын ескерген жөн.',
    ],
    debrief: {
      referenceConclusion: 'Эталон қорытынды: созылмалы пародонтит (periodontitis) темекі шегетіндердің 60,0%-ында (70-тен 42) және шекпейтіндердің 30,0%-ында (130-дан 39) анықталды. Байланыс статистикалық маңызды (χ² = 17,0; p < 0,001). Мүмкіндіктер қатынасы (odds ratio, OR) = 3,5 (95% СА 1,9–6,4); ал таралу темекі шегетіндерде 2 есе жоғары — нәтиже жиі кездескенде OR таралу қатынасын асыра бағалайды. Зерттеу бір сәттік (cross-sectional study): уақыт бойынша реттілікті анықтау және себепті дәлелдеу мүмкін емес; шатастырушы факторлар (жас, ауыз қуысының гигиенасы) болуы мүмкін.',
      typesRepeat: 'Айнымалылар түрлері: бинарлы нәтиже мен фактор, сандық жас пен темекі саны',
      methodSecondTryRepeat: '2×2 кестесіне χ²-критерий және мүмкіндіктер қатынасы',
      methodFailedRepeat: 'Екі бинарлы айнымалыға әдіс таңдау',
      aiFound: 'ЖИ қатесі табылды: мүмкіндіктер қатынасы «соншама есе жиі» деп берілді',
      aiMissed: 'ЖИ қатесі табылмады (3-фрагмент: мүмкіндіктер қатынасы 3,5 ≠ «3,5 есе жиі»; таралу 2 есе жоғары — 60% және 30%)',
      aiRepeat: 'Нәтиже жиі кездескенде мүмкіндіктер қатынасы мен таралу қатынасы',
      disputeSteps: ['7-қадам. Интерпретация', '8-қадам. ЖИ-ді тексеру', '5-қадам. Әдісті таңдау'],
    },
    tutor: {
      1: ['Бір сәттік зерттеу деген не?', 'Темекі шегу пародонт тіндеріне қалай әсер етеді?'],
      2: ['Бағандар арасындағы қайшылықтарды қалай табуға болады?', 'Неге бинарлы айнымалыда 3 мәні болмауы керек?'],
      3: ['Темекі шегу (иә/жоқ) — айнымалының қай түрі?', 'Мұнда нәтиже (outcome) не, ал фактор не?'],
      5: ['χ²-критерий қашан қолданылады?', 'Мүмкіндіктер қатынасы нені көрсетеді?'],
      6: ['R-дегі glm() функциясы family = binomial-мен не істейді?', 'Логистикалық регрессиядан OR мен 95% СА қалай алынады?'],
      9: ['Мүмкіндіктер қатынасы таралу қатынасынан немен ерекшеленеді?'],
      10: ['Келесі кейске қалай дайындалуға болады?'],
    },
  },

  en: {
    title: 'Smoking and chronic periodontitis: a cross-sectional study',
    shortTitle: 'Smoking and periodontitis',
    situation: {
      paragraphs: [
        'You are a periodontist at a dental clinic in the Training Territory. The clinic is preparing a smoking cessation support programme for its patients. To justify it at the clinical board, you need to assess how much more common chronic periodontitis is among smokers.',
        'A cross-sectional study was carried out: over two months, **200** adult patients attending a preventive check-up were examined. Smoking was recorded from the patient’s report; periodontitis was diagnosed using clinical and radiographic criteria.',
      ],
      goal: 'After this case you will be able to compare the prevalence of a binary outcome between two groups with the χ² test, calculate an odds ratio (OR) with a 95% CI, and avoid confusing the odds ratio with the prevalence ratio.',
    },
    dataErrors: {
      4: 'smoker = 0 but cigarettes_day = 20 — a non-smoker cannot smoke 20 cigarettes a day (the columns contradict each other)',
      6: 'Age of 360 years — a typo (probably 36)',
      10: 'periodontitis = 3 — only 0 and 1 are allowed in a binary variable',
    },
    retryHint: 'Check age, the codes of the binary variables and whether the smoker and cigarettes_day columns agree.',
    allFoundNote: 'All three problems found. The values are corrected from the outpatient records in the analysis; they do not affect the result for smoking and periodontitis.',
    variables: {
      id: 'Patient number', age: 'Age, years', sex: 'Sex', smoker: 'Smoking (1 — yes, 0 — no)',
      cig: 'Cigarettes per day', bleeding: 'Gingival bleeding index, %', perio: 'Chronic periodontitis (1 — yes, 0 — no)',
    },
    method: {
      question: 'You need to compare the prevalence of chronic periodontitis between smokers and non-smokers and estimate the strength of the association. Which method fits?',
      options: ['χ² test for a 2×2 table and the odds ratio (OR) with a 95% CI', 'Independent-samples t-test on age', 'Mann–Whitney U test on cigarettes per day', "McNemar's test", 'Pearson correlation between smoking and the bleeding index'],
      retryHint: 'Think: what type are the outcome and the factor, how many groups are there, and are they independent?',
      failNote: 'Both attempts used. Direction: the association between two binary variables in independent groups is tested with the χ² test for a 2×2 table, and its strength is described by the odds ratio with a 95% CI. The method is marked as an area for growth in the debriefing.',
    },
    errors: {
      R: 'Error in table(...): all arguments must have the same length — column not found.',
      Python: 'KeyError: column not found in the table.',
    },
    chartTitle: 'Prevalence of chronic periodontitis, %',
    bars: ['Smokers', 'Non-smokers'],
    checklist: ['Prevalence of periodontitis in both groups', 'Odds ratio (OR) and its 95% CI', 'χ² statistic and p-value', 'Limitation: cross-sectional design, cause not proven, possible confounding'],
    fragments: [
      'Chronic periodontitis was found in 60.0% of smokers and in 30.0% of non-smokers.',
      'χ² = 17.0; p < 0.001; odds ratio (OR) = 3.5 (95% CI 1.9–6.4).',
      'Therefore, periodontitis occurs 3.5 times more often in smokers than in non-smokers.',
      'To refine the association, patients’ age and oral hygiene should be taken into account.',
    ],
    debrief: {
      referenceConclusion: 'Reference conclusion: chronic periodontitis was found in 60.0% of smokers (42 of 70) and in 30.0% of non-smokers (39 of 130). The association is statistically significant (χ² = 17.0; p < 0.001). The odds ratio (OR) = 3.5 (95% CI 1.9–6.4), while the prevalence among smokers is twice as high — with a common outcome the OR overestimates the prevalence ratio. The study is cross-sectional: the temporal sequence cannot be established and causation is not proven; confounding (age, oral hygiene) is possible.',
      typesRepeat: 'Variable types: binary outcome and factor, quantitative age and cigarettes per day',
      methodSecondTryRepeat: 'χ² test and odds ratio for a 2×2 table',
      methodFailedRepeat: 'Choosing a method for two binary variables',
      aiFound: 'AI error found: the odds ratio was presented as “so many times more often”',
      aiMissed: 'AI error not found (fragment 3: an odds ratio of 3.5 ≠ “3.5 times more often”; the prevalence is twice as high — 60% vs 30%)',
      aiRepeat: 'Odds ratio vs prevalence ratio with a common outcome',
      disputeSteps: ['Step 7. Interpretation', 'Step 8. AI check', 'Step 5. Method choice'],
    },
    tutor: {
      1: ['What is a cross-sectional study?', 'How does smoking affect periodontal tissues?'],
      2: ['How do I find contradictions between columns?', 'Why can’t a binary variable have the value 3?'],
      3: ['What type of variable is smoking (yes/no)?', 'What is the outcome here, and what is the factor?'],
      5: ['When is the χ² test used?', 'What does an odds ratio show?'],
      6: ['What does glm() with family = binomial do in R?', 'How do I get the OR and 95% CI from a logistic regression?'],
      9: ['How does an odds ratio differ from a prevalence ratio?'],
      10: ['How do I prepare for the next case?'],
    },
  },
}

// выводы сняты настоящим запуском в браузере (WebR 0.4.2 / Pyodide 0.26.4), 26.11.2026
const OUTPUTS: CaseDefinition['code']['outputs'] = {
  R: "   \n      0   1\n  0 0.7 0.3\n  1 0.4 0.6\n\n\tPearson's Chi-squared test\n\ndata:  tab\nX-squared = 16.993, df = 1, p-value = 3.751e-05\n\n                   OR     2.5 %    97.5 %\n(Intercept) 0.4285714 0.2945181 0.6236406\nsmoker      3.5000000 1.9059948 6.4270901",
  Python: "periodontitis    0    1\nsmoker                 \n0              0.7  0.3\n1              0.4  0.6\n16.99346405228758 3.750871536168111e-05 1\nconst     0.428571\nsmoker    3.500000\ndtype: float64\n               0         1\nconst   0.294518  0.623641\nsmoker  1.905995  6.427091",
}

const COLUMNS = ['id', 'age', 'sex', 'smoker', 'cigarettes_day', 'bleeding_index', 'periodontitis']

export function buildCase43(lang: Lang): CaseDefinition {
  const T = TEXT[lang]
  return {
    id: '43',
    title: T.title,
    shortTitle: T.shortTitle,
    situation: T.situation,
    data: {
      fileName: 'case43_smoking_periodontitis.csv',
      totalRows: 200,
      columns: COLUMNS,
      preview: generateCase43Rows(lang).slice(0, 15),
      errors: T.dataErrors,
      retryHint: T.retryHint,
      allFoundNote: T.allFoundNote,
      csv: () => toCsv(COLUMNS, generateCase43Rows(lang, false)),
    },
    variables: [
      { key: 'id', label: T.variables.id, expected: 'id' },
      { key: 'age', label: T.variables.age, expected: 'q' },
      { key: 'sex', label: T.variables.sex, expected: 'n', accepted: ['b'] },
      { key: 'smoker', label: T.variables.smoker, expected: 'b', accepted: ['n'] },
      { key: 'cig', label: T.variables.cig, expected: 'q' },
      { key: 'bleeding', label: T.variables.bleeding, expected: 'q' },
      { key: 'perio', label: T.variables.perio, expected: 'b', accepted: ['n'] },
    ],
    outcome: 'perio',
    method: { ...T.method, correct: 0 },
    code: {
      templates: {
        R: [
          'd <- read.csv("case43_smoking_periodontitis.csv")',
          'tab <- table(d$[0], d$[1])',
          'prop.table(tab, 1)',
          'chisq.test(tab, correct = FALSE)',
          'm <- glm(periodontitis ~ smoker, data = d, family = binomial)',
          'exp(cbind(OR = coef(m), confint.default(m)))',
        ],
        Python: [
          'import numpy as np',
          'import pandas as pd',
          'import statsmodels.api as sm',
          'from scipy.stats import chi2_contingency',
          'd = pd.read_csv("case43_smoking_periodontitis.csv")',
          'tab = pd.crosstab(d["[0]"], d["[1]"])',
          'print(pd.crosstab(d["smoker"], d["periodontitis"], normalize="index"))',
          'chi2, p, dof, _ = chi2_contingency(tab, correction=False)',
          'print(chi2, p, dof)',
          'm = sm.Logit(d["periodontitis"], sm.add_constant(d["smoker"])).fit(disp=0)',
          'print(np.exp(m.params))',
          'print(np.exp(m.conf_int()))',
        ],
      },
      blankAnswers: ['smoker', 'periodontitis'],
      freeRequired: [
        { source: '(chisq\\.test|chi2_contingency)' }, { source: '(glm|Logit|logit|odds|oddsratio|Table2x2)' },
        { source: 'smoker' }, { source: 'periodontitis' },
      ],
      outputs: OUTPUTS,
      errors: T.errors,
      chart: { title: T.chartTitle, bars: [[T.bars[0], 60.0], [T.bars[1], 30.0]] },
    },
    interpretation: {
      checklist: [
        { label: T.checklist[0], pattern: PATTERNS.shares },
        { label: T.checklist[1], pattern: PATTERNS.or },
        { label: T.checklist[2], pattern: PATTERNS.test },
        { label: T.checklist[3], pattern: PATTERNS.limitation },
      ],
    },
    aiTrap: { fragments: T.fragments, wrongIndex: 2, explanation: PATTERNS.aiTrap },
    debrief: T.debrief,
    tutor: { quick: T.tutor },
  }
}
