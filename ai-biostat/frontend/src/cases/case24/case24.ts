import type { Lang } from '@/api/types'
import type { CaseDefinition, Pattern } from '@/domain/cases/CaseDefinition'
import { int, rng, shuffledUnits } from '../shared/synthetic'
import { toCsv } from '@/domain/analysis/Dataset'

/**
 * Кейс 24 (специалисты). Вакцинация медработников против гриппа: проспективная когорта за эпидсезон,
 * относительный риск (RR) с 95% ДИ и эффективность вакцины VE = 1 − RR. Вымышленный кейс (Claude, 14.12.2026,
 * по просьбе автора) — нужна экспертиза. Таблица vaccinated × flu: привитые 18/360 (5%), непривитые 36/240 (15%); n = 600.
 * Эталон: RR = 0,333 (95% ДИ 0,194–0,573), VE = 66,7% (42,7–80,6%), χ² p < 0,001 (вывод R/Python — см. OUTPUTS).
 */
const LABELS: Record<Lang, { sex: [string, string]; prof: [string, string, string]; yes: string }> = {
  ru: { sex: ['М', 'Ж'], prof: ['врач', 'медсестра', 'санитар'], yes: 'да' },
  kk: { sex: ['Е', 'Ә'], prof: ['дәрігер', 'мейіргер', 'санитар'], yes: 'иә' },
  en: { sex: ['M', 'F'], prof: ['doctor', 'nurse', 'orderly'], yes: 'yes' },
}

export function generateCase24Rows(lang: Lang = 'ru', dirty = true) {
  const R = rng(2424)
  const L = LABELS[lang]
  const units = shuffledUnits<[number, number]>(R, [[[1, 1], 18], [[1, 0], 342], [[0, 1], 36], [[0, 0], 204]])
  const rows: Record<string, string | number>[] = units.map(([vac, flu], i) => ({
    id: i + 1,
    age: int(R, 22, 64),
    sex: R() < 0.25 ? L.sex[0] : L.sex[1],
    profession: L.prof[R() < 0.3 ? 0 : R() < 0.75 ? 1 : 2],
    vaccinated: vac,
    flu,
  }))
  if (!dirty) return rows
  // «грязь» для шага 2
  rows[1].vaccinated = 2
  rows[6].age = 6
  rows[11].flu = L.yes
  return rows
}

const PATTERNS = {
  risks: { source: '(\\b5\\s?%|\\b15\\s?%|0[,.]05|0[,.]15|риск|тәуекел|risk)', flags: 'i' },
  rr: { source: '(\\bRR\\b|относительн|салыстырмалы|relative risk|0[,.]33)', flags: 'i' },
  ve: { source: '(\\bVE\\b|эффективност|тиімділ|effectiveness|66[,.]7|67\\s?%)', flags: 'i' },
  limitation: { source: '(наблюдат|когорт|рандомиз|смешив|confound|здоров|healthy|причин|себеп|бақылау|рандом|caus|observational|randomi|огранич|шектеу|limit)', flags: 'i' },
  aiTrap: { source: '(наблюдат|когорт|не рандомиз|нерандомиз|смешив|confound|здоров|healthy|причин|caus|observational|randomi|себеп|бақылау|рандом)', flags: 'i' },
} satisfies Record<string, Pattern>

interface Text {
  title: string
  shortTitle: string
  situation: CaseDefinition['situation']
  dataErrors: Record<number, string>
  retryHint: string
  allFoundNote: string
  variables: Record<'id' | 'age' | 'sex' | 'profession' | 'vaccinated' | 'flu', string>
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
    title: 'Вакцинация медработников против гриппа: эффективность вакцины',
    shortTitle: 'Вакцинация против гриппа',
    situation: {
      paragraphs: [
        'Вы — эпидемиолог многопрофильной больницы Учебной территории. Перед эпидсезоном часть сотрудников привилась против гриппа, часть отказалась. Главный врач просит оценить, насколько вакцинация снизила риск гриппа у персонала, — для отчёта и кампании вакцинации на следующий год.',
        'Проспективная когорта: **600** сотрудников наблюдали весь эпидсезон; **360** привиты, **240** — нет. Исход — грипп, подтверждённый лабораторно (ПЦР). Сотрудники сами решали, прививаться ли, — исследование наблюдательное, не рандомизированное.',
      ],
      goal: 'Что вы будете уметь после кейса: рассчитывать риск в группах, относительный риск (RR) с 95% ДИ и эффективность вакцины VE = 1 − RR, а также объяснять, почему наблюдательная когорта не доказывает причинный эффект.',
    },
    dataErrors: {
      2: 'Вакцинация = 2 — допустимы только 1 (привит) и 0 (не привит)',
      7: 'Возраст 6 лет — невозможен для сотрудника больницы',
      12: 'Исход записан словом «да» вместо кода 1 — несогласованное кодирование',
    },
    retryHint: 'Проверьте допустимые значения бинарных переменных, правдоподобие возраста и единый формат кодирования исхода.',
    allFoundNote: 'Все три проблемы найдены. В анализе значения исправлены по журналу вакцинации и отдела кадров; на итог они не влияют.',
    variables: {
      id: 'Номер сотрудника', age: 'Возраст, лет', sex: 'Пол', profession: 'Должность',
      vaccinated: 'Привит против гриппа (1 — да, 0 — нет)', flu: 'Лабораторно подтверждённый грипп за сезон (1 — да, 0 — нет)',
    },
    method: {
      question: 'Нужно оценить, во сколько раз риск гриппа у привитых ниже, чем у непривитых, с 95% ДИ, и рассчитать эффективность вакцины. Дизайн — когорта (известны все привитые и непривитые и их исходы). Какой метод подходит?',
      options: ['Отношение шансов из исследования «случай-контроль»', 'Относительный риск (RR) с 95% ДИ и эффективность вакцины VE = 1 − RR', 't-критерий Стьюдента для возраста', 'Коэффициент корреляции Пирсона', 'Критерий Мак-Немара'],
      retryHint: 'Подумайте: в когорте известны риски в обеих группах. Какая мера прямо сравнивает риски и как из неё получить эффективность вакцины?',
      failNote: 'Обе попытки использованы. Направление: в когорте сравнивают риски — относительный риск RR с 95% ДИ, а эффективность вакцины VE = (1 − RR) × 100%. Метод отмечен в дебрифинге как зона роста.',
    },
    errors: {
      R: 'Error in `[.default`(tab, "1", "1"): индекс за пределами — проверьте названия столбцов.',
      Python: 'KeyError: столбец не найден в таблице.',
    },
    chartTitle: 'Доля заболевших гриппом за сезон',
    groups: ['Привитые', 'Непривитые'],
    checklist: ['Риск гриппа в каждой группе', 'RR с 95% ДИ', 'Эффективность вакцины VE с ДИ', 'Ограничение: наблюдательный дизайн, возможное смешивание'],
    fragments: [
      'За сезон гриппом заболели 5% привитых (18 из 360) и 15% непривитых (36 из 240).',
      'Относительный риск RR = 0,33 (95% ДИ 0,19–0,57), эффективность вакцины VE = 67% (43–81%).',
      'Следовательно, исследование доказало, что вакцинация сама по себе втрое снижает заболеваемость, — других объяснений различия нет.',
      'ДИ для RR не включает 1, различие статистически значимо (p < 0,001).',
    ],
    debrief: {
      referenceConclusion: 'Эталонный вывод: за эпидсезон гриппом заболели 5,0% привитых (18 из 360) и 15,0% непривитых (36 из 240). Относительный риск RR = 0,33 (95% ДИ 0,19–0,57; p < 0,001): риск гриппа у привитых примерно втрое ниже. Эффективность вакцины VE = 1 − RR = 66,7% (95% ДИ 42,7–80,6%). Исследование наблюдательное и не рандомизированное: прививались по желанию, поэтому возможно смешивание (более здоровые и осторожные сотрудники чаще прививаются) — оценка VE может быть завышена, это связь, а не доказанный причинный эффект.',
      typesRepeat: 'Типы переменных: бинарное воздействие (вакцинация) и бинарный исход (грипп)',
      methodSecondTryRepeat: 'Чем относительный риск отличается от отношения шансов и когда какой использовать',
      methodFailedRepeat: 'Относительный риск и эффективность вакцины в когорте',
      aiFound: 'Найдена ошибка ИИ: из наблюдательной когорты сделан вывод о доказанном причинном эффекте',
      aiMissed: 'Ошибка ИИ не найдена (фрагмент 3: наблюдательная, не рандомизированная когорта не доказывает причинный эффект — возможно смешивание, «эффект здорового привитого»)',
      aiRepeat: 'Причинность и смешивание в наблюдательных исследованиях',
      disputeSteps: ['Шаг 7. Интерпретация', 'Шаг 8. Проверка ИИ', 'Шаг 5. Выбор метода'],
    },
    tutor: {
      1: ['Что такое проспективное когортное исследование?', 'Что такое эффективность вакцины (VE)?'],
      2: ['Какие значения допустимы для бинарной переменной?', 'Как найти неправдоподобные значения возраста?'],
      3: ['Вакцинация 1/0 — это бинарная или количественная переменная?', 'Что здесь исход, а что воздействие?'],
      5: ['Чем относительный риск отличается от отношения шансов?', 'Почему в когорте можно считать риск, а в «случай-контроль» — нет?'],
      9: ['Как из RR получить эффективность вакцины?', 'Что такое «эффект здорового привитого»?'],
      10: ['Как подготовиться к следующему кейсу?'],
    },
  },

  kk: {
    title: 'Медицина қызметкерлерін тұмауға қарсы вакцинациялау: вакцинаның тиімділігі',
    shortTitle: 'Тұмауға қарсы вакцинация',
    situation: {
      paragraphs: [
        'Сіз — Оқу аумағындағы көпбейінді аурухананың эпидемиологысыз. Эпидмаусым алдында қызметкерлердің бір бөлігі тұмауға қарсы екпе алды, бір бөлігі бас тартты. Бас дәрігер есеп пен келесі жылғы вакцинация науқаны үшін вакцинация қызметкерлердің тұмауға шалдығу тәуекелін қаншалықты төмендеткенін бағалауды сұрайды.',
        'Проспективті когорта: **600** қызметкер бүкіл эпидмаусым бойы бақыланды; **360** екпе алған, **240** — алмаған. Нәтиже — зертханалық расталған (ПТР) тұмау. Екпе алу-алмауды қызметкерлер өздері шешті — зерттеу бақылаулық, рандомизацияланбаған.',
      ],
      goal: 'Кейстен кейін не істей аласыз: топтардағы тәуекелді, 95% СА-мен салыстырмалы тәуекелді (RR) және вакцина тиімділігін VE = 1 − RR есептеу, сондай-ақ бақылаулық когорта неге себепті әсерді дәлелдемейтінін түсіндіру.',
    },
    dataErrors: {
      2: 'Вакцинация = 2 — тек 1 (екпе алған) және 0 (алмаған) рұқсат етілген',
      7: 'Жасы 6 — аурухана қызметкері үшін мүмкін емес',
      12: 'Нәтиже 1 кодының орнына «иә» сөзімен жазылған — кодтау біркелкі емес',
    },
    retryHint: 'Бинарлы айнымалылардың рұқсат етілген мәндерін, жастың шынайылығын және нәтижені кодтаудың бірыңғай форматын тексеріңіз.',
    allFoundNote: 'Үш мәселенің бәрі табылды. Талдауда мәндер вакцинация журналы мен кадр бөлімі бойынша түзетілді; олар қорытындыға әсер етпейді.',
    variables: {
      id: 'Қызметкер нөмірі', age: 'Жасы, жыл', sex: 'Жынысы', profession: 'Лауазымы',
      vaccinated: 'Тұмауға қарсы екпе алған (1 — иә, 0 — жоқ)', flu: 'Маусымда зертханалық расталған тұмау (1 — иә, 0 — жоқ)',
    },
    method: {
      question: 'Екпе алғандарда тұмау тәуекелі екпе алмағандарға қарағанда неше есе төмен екенін 95% СА-мен бағалап, вакцинаның тиімділігін есептеу керек. Дизайн — когорта (барлық екпе алғандар мен алмағандар және олардың нәтижелері белгілі). Қай әдіс сәйкес келеді?',
      options: ['«Жағдай-бақылау» зерттеуіндегі мүмкіндіктер қатынасы', '95% СА-мен салыстырмалы тәуекел (RR) және вакцина тиімділігі VE = 1 − RR', 'Жасқа арналған Стьюдент t-критерийі', 'Пирсон корреляция коэффициенті', 'Мак-Немар критерийі'],
      retryHint: 'Ойланыңыз: когортада екі топтағы тәуекел де белгілі. Қай көрсеткіш тәуекелдерді тікелей салыстырады және одан вакцина тиімділігін қалай алуға болады?',
      failNote: 'Екі әрекет те пайдаланылды. Бағыт: когортада тәуекелдер салыстырылады — 95% СА-мен салыстырмалы тәуекел RR, ал вакцина тиімділігі VE = (1 − RR) × 100%. Әдіс дебрифингте даму аймағы ретінде белгіленді.',
    },
    errors: {
      R: 'Error in `[.default`(tab, "1", "1"): индекс шектен тыс — баған атауларын тексеріңіз.',
      Python: 'KeyError: кестеде мұндай баған жоқ.',
    },
    chartTitle: 'Маусымда тұмаумен ауырғандар үлесі',
    groups: ['Екпе алғандар', 'Екпе алмағандар'],
    checklist: ['Әр топтағы тұмау тәуекелі', '95% СА-мен RR', 'СА-мен вакцина тиімділігі VE', 'Шектеу: бақылаулық дизайн, ықтимал шатастыру'],
    fragments: [
      'Маусымда екпе алғандардың 5%-ы (360-тан 18) және екпе алмағандардың 15%-ы (240-тан 36) тұмаумен ауырды.',
      'Салыстырмалы тәуекел RR = 0,33 (95% СА 0,19–0,57), вакцина тиімділігі VE = 67% (43–81%).',
      'Демек, зерттеу вакцинацияның өзі ауырушылықты үш есе төмендететінін дәлелдеді — айырманың басқа түсіндірмесі жоқ.',
      'RR үшін СА 1-ді қамтымайды, айырма статистикалық маңызды (p < 0,001).',
    ],
    debrief: {
      referenceConclusion: 'Эталон қорытынды: эпидмаусымда екпе алғандардың 5,0%-ы (360-тан 18) және екпе алмағандардың 15,0%-ы (240-тан 36) тұмаумен ауырды. Салыстырмалы тәуекел RR = 0,33 (95% СА 0,19–0,57; p < 0,001): екпе алғандарда тұмау тәуекелі шамамен үш есе төмен. Вакцина тиімділігі VE = 1 − RR = 66,7% (95% СА 42,7–80,6%). Зерттеу бақылаулық және рандомизацияланбаған: екпені қалауы бойынша алды, сондықтан шатастыру болуы мүмкін (денсаулығы жақсы және сақ қызметкерлер жиірек екпе алады) — VE бағасы асыра көрсетілуі мүмкін, бұл дәлелденген себепті әсер емес, байланыс.',
      typesRepeat: 'Айнымалылар түрлері: бинарлы әсер (вакцинация) және бинарлы нәтиже (тұмау)',
      methodSecondTryRepeat: 'Салыстырмалы тәуекел мүмкіндіктер қатынасынан қалай ерекшеленеді және қайсысы қашан қолданылады',
      methodFailedRepeat: 'Когортадағы салыстырмалы тәуекел және вакцина тиімділігі',
      aiFound: 'ЖИ қатесі табылды: бақылаулық когортадан дәлелденген себепті әсер туралы қорытынды жасалған',
      aiMissed: 'ЖИ қатесі табылмады (3-фрагмент: бақылаулық, рандомизацияланбаған когорта себепті әсерді дәлелдемейді — шатастыру мүмкін, «сау екпе алушы әсері»)',
      aiRepeat: 'Бақылаулық зерттеулердегі себептілік және шатастыру',
      disputeSteps: ['7-қадам. Интерпретация', '8-қадам. ЖИ-ді тексеру', '5-қадам. Әдісті таңдау'],
    },
    tutor: {
      1: ['Проспективті когорттық зерттеу деген не?', 'Вакцина тиімділігі (VE) деген не?'],
      2: ['Бинарлы айнымалы үшін қандай мәндер рұқсат етілген?', 'Жастың шынайы емес мәндерін қалай табуға болады?'],
      3: ['Вакцинация 1/0 — бинарлы ма, әлде сандық айнымалы ма?', 'Мұнда нәтиже қайсы, әсер қайсы?'],
      5: ['Салыстырмалы тәуекел мүмкіндіктер қатынасынан қалай ерекшеленеді?', 'Неге когортада тәуекелді есептеуге болады, ал «жағдай-бақылауда» — жоқ?'],
      9: ['RR-ден вакцина тиімділігін қалай алуға болады?', '«Сау екпе алушы әсері» деген не?'],
      10: ['Келесі кейске қалай дайындалуға болады?'],
    },
  },

  en: {
    title: 'Influenza vaccination of healthcare workers: vaccine effectiveness',
    shortTitle: 'Influenza vaccination',
    situation: {
      paragraphs: [
        'You are the epidemiologist of a multidisciplinary hospital in the Training Territory. Before the flu season some staff were vaccinated against influenza and some declined. The chief physician asks you to estimate how much vaccination reduced the risk of influenza among staff — for a report and next year’s vaccination campaign.',
        'Prospective cohort: **600** staff members were followed for the whole season; **360** were vaccinated, **240** were not. The outcome is laboratory-confirmed influenza (PCR). Staff decided for themselves whether to be vaccinated — the study is observational, not randomised.',
      ],
      goal: 'After this case you will be able to calculate the risk in each group, the relative risk (RR) with a 95% CI and vaccine effectiveness VE = 1 − RR, and explain why an observational cohort does not prove a causal effect.',
    },
    dataErrors: {
      2: 'Vaccinated = 2 — only 1 (vaccinated) and 0 (not vaccinated) are allowed',
      7: 'Age 6 years — impossible for a hospital employee',
      12: 'The outcome is written as the word “yes” instead of the code 1 — inconsistent coding',
    },
    retryHint: 'Check the allowed values of binary variables, whether ages are plausible, and whether the outcome is coded in one format.',
    allFoundNote: 'All three problems found. The values are corrected from the vaccination log and HR records in the analysis; they do not affect the result.',
    variables: {
      id: 'Employee number', age: 'Age, years', sex: 'Sex', profession: 'Position',
      vaccinated: 'Vaccinated against influenza (1 — yes, 0 — no)', flu: 'Laboratory-confirmed influenza during the season (1 — yes, 0 — no)',
    },
    method: {
      question: 'You need to estimate how many times lower the risk of influenza is in vaccinated than in unvaccinated staff, with a 95% CI, and calculate vaccine effectiveness. The design is a cohort (all vaccinated and unvaccinated staff and their outcomes are known). Which method fits?',
      options: ['Odds ratio from a case-control study', 'Relative risk (RR) with a 95% CI and vaccine effectiveness VE = 1 − RR', 'Student’s t-test for age', 'Pearson correlation coefficient', 'McNemar test'],
      retryHint: 'Think: in a cohort the risks in both groups are known. Which measure compares risks directly, and how do you get vaccine effectiveness from it?',
      failNote: 'Both attempts used. Direction: a cohort compares risks — the relative risk RR with a 95% CI, and vaccine effectiveness VE = (1 − RR) × 100%. The method is marked as an area for growth in the debriefing.',
    },
    errors: {
      R: 'Error in `[.default`(tab, "1", "1"): subscript out of bounds — check the column names.',
      Python: 'KeyError: column not found in the table.',
    },
    chartTitle: 'Proportion with influenza during the season',
    groups: ['Vaccinated', 'Unvaccinated'],
    checklist: ['Risk of influenza in each group', 'RR with 95% CI', 'Vaccine effectiveness VE with CI', 'Limitation: observational design, possible confounding'],
    fragments: [
      'During the season 5% of vaccinated staff (18 of 360) and 15% of unvaccinated staff (36 of 240) had influenza.',
      'Relative risk RR = 0.33 (95% CI 0.19–0.57), vaccine effectiveness VE = 67% (43–81%).',
      'Therefore, the study proved that vaccination by itself cuts the incidence threefold — there is no other explanation for the difference.',
      'The CI for the RR does not include 1; the difference is statistically significant (p < 0.001).',
    ],
    debrief: {
      referenceConclusion: 'Reference conclusion: during the season 5.0% of vaccinated staff (18 of 360) and 15.0% of unvaccinated staff (36 of 240) had influenza. Relative risk RR = 0.33 (95% CI 0.19–0.57; p < 0.001): the risk of influenza in vaccinated staff is about three times lower. Vaccine effectiveness VE = 1 − RR = 66.7% (95% CI 42.7–80.6%). The study is observational and not randomised: staff chose to be vaccinated, so confounding is possible (healthier and more cautious staff get vaccinated more often) — VE may be overestimated; this is an association, not a proven causal effect.',
      typesRepeat: 'Variable types: binary exposure (vaccination) and binary outcome (influenza)',
      methodSecondTryRepeat: 'How the relative risk differs from the odds ratio and when to use each',
      methodFailedRepeat: 'Relative risk and vaccine effectiveness in a cohort',
      aiFound: 'AI error found: a proven causal effect was claimed from an observational cohort',
      aiMissed: 'AI error not found (fragment 3: an observational, non-randomised cohort does not prove a causal effect — confounding, the “healthy vaccinee effect”, is possible)',
      aiRepeat: 'Causality and confounding in observational studies',
      disputeSteps: ['Step 7. Interpretation', 'Step 8. AI check', 'Step 5. Choosing the method'],
    },
    tutor: {
      1: ['What is a prospective cohort study?', 'What is vaccine effectiveness (VE)?'],
      2: ['Which values are allowed for a binary variable?', 'How do I find implausible ages?'],
      3: ['Is vaccination 1/0 a binary or a quantitative variable?', 'Which variable is the outcome and which is the exposure?'],
      5: ['How does the relative risk differ from the odds ratio?', 'Why can risk be calculated in a cohort but not in a case-control study?'],
      9: ['How do I get vaccine effectiveness from the RR?', 'What is the “healthy vaccinee effect”?'],
      10: ['How do I prepare for the next case?'],
    },
  },
}

/** Вывод настоящего запуска (WebR 0.4.2 / Pyodide 0.26.4) — снят настоящим запуском 14.12.2026. */
const OUTPUTS: CaseDefinition['code']['outputs'] = {
  R: "        outcome\nexposure   0   1\n       0 204  36\n       1 342  18\n  risk_vacc risk_unvacc          RR      CI_low     CI_high \n     0.0500      0.1500      0.3333      0.1939      0.5730 \nVE = 66.7 %, 95% CI 42.7 - 80.6 %\n\n\tPearson's Chi-squared test\n\ndata:  tab\nX-squared = 17.582, df = 1, p-value = 2.751e-05",
  Python: "flu           0   1\nvaccinated         \n0           204  36\n1           342  18\nrisk_vacc=0.0500 risk_unvacc=0.1500 RR=0.3333 CI=0.1939-0.5730\nVE=66.7%, 95% CI 42.7-80.6%\n17.582 2.7512032496213664e-05 1",
}

const COLUMNS = ['id', 'age', 'sex', 'profession', 'vaccinated', 'flu']

export function buildCase24(lang: Lang): CaseDefinition {
  const T = TEXT[lang]
  return {
    id: '24',
    title: T.title,
    shortTitle: T.shortTitle,
    situation: T.situation,
    data: {
      fileName: 'case24_flu_vaccine.csv',
      totalRows: 600,
      columns: COLUMNS,
      preview: generateCase24Rows(lang).slice(0, 15),
      errors: T.dataErrors,
      retryHint: T.retryHint,
      allFoundNote: T.allFoundNote,
      csv: () => toCsv(COLUMNS, generateCase24Rows(lang, false)),
    },
    variables: [
      { key: 'id', label: T.variables.id, expected: 'id' },
      { key: 'age', label: T.variables.age, expected: 'q' },
      { key: 'sex', label: T.variables.sex, expected: 'n', accepted: ['b'] },
      { key: 'profession', label: T.variables.profession, expected: 'n' },
      { key: 'vaccinated', label: T.variables.vaccinated, expected: 'b', accepted: ['n'] },
      { key: 'flu', label: T.variables.flu, expected: 'b', accepted: ['n'] },
    ],
    outcome: 'flu',
    method: { ...T.method, correct: 1 },
    code: {
      templates: {
        R: [
          'd <- read.csv("case24_flu_vaccine.csv")',
          'tab <- table(exposure = d$[0], outcome = d$[1])',
          'print(tab)',
          'risk <- tab[, "1"] / rowSums(tab)',
          'rr <- unname(risk["1"] / risk["0"])',
          'se <- sqrt(1/tab["1", "1"] - 1/sum(tab["1", ]) + 1/tab["0", "1"] - 1/sum(tab["0", ]))',
          'ci <- exp(log(rr) + c(-1, 1) * qnorm(0.975) * se)',
          'round(c(risk_vacc = unname(risk["1"]), risk_unvacc = unname(risk["0"]), RR = rr, CI_low = min(ci), CI_high = max(ci)), 4)',
          'cat("VE =", round(100 * (1 - rr), 1), "%, 95% CI", round(100 * (1 - max(ci)), 1), "-", round(100 * (1 - min(ci)), 1), "%\\n")',
          'chisq.test(tab, correct = FALSE)',
        ],
        Python: [
          'import numpy as np',
          'import pandas as pd',
          'from scipy.stats import chi2_contingency',
          'd = pd.read_csv("case24_flu_vaccine.csv")',
          'tab = pd.crosstab(d["[0]"], d["[1]"])',
          'print(tab)',
          'risk = tab.get(1) / tab.sum(axis=1)',
          'rr = risk.get(1) / risk.get(0)',
          'se = np.sqrt(1/tab.loc[1, 1] - 1/tab.loc[1, :].sum() + 1/tab.loc[0, 1] - 1/tab.loc[0, :].sum())',
          'lo, hi = np.exp(np.log(rr) + np.array([-1, 1]) * 1.959964 * se)',
          'print(f"risk_vacc={risk.get(1):.4f} risk_unvacc={risk.get(0):.4f} RR={rr:.4f} CI={lo:.4f}-{hi:.4f}")',
          'print(f"VE={100*(1-rr):.1f}%, 95% CI {100*(1-hi):.1f}-{100*(1-lo):.1f}%")',
          'chi2, p, dof, _ = chi2_contingency(tab, correction=False)',
          'print(round(chi2, 3), p, dof)',
        ],
      },
      blankAnswers: ['vaccinated', 'flu'],
      freeRequired: [{ source: 'vaccinated' }, { source: 'flu' }, { source: '(table|crosstab)' }],
      outputs: OUTPUTS,
      errors: T.errors,
      chart: { title: T.chartTitle, bars: [[T.groups[0], 5.0], [T.groups[1], 15.0]] },
    },
    interpretation: {
      checklist: [
        { label: T.checklist[0], pattern: PATTERNS.risks },
        { label: T.checklist[1], pattern: PATTERNS.rr },
        { label: T.checklist[2], pattern: PATTERNS.ve },
        { label: T.checklist[3], pattern: PATTERNS.limitation },
      ],
    },
    aiTrap: { fragments: T.fragments, wrongIndex: 2, explanation: PATTERNS.aiTrap },
    debrief: T.debrief,
    tutor: { quick: T.tutor },
  }
}
