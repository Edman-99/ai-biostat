import type { Lang } from '@/api/types'
import type { CaseDefinition, Pattern } from '@/domain/cases/CaseDefinition'
import { int, rng, shuffledUnits } from '../shared/synthetic'
import { toCsv } from '@/domain/analysis/Dataset'

/**
 * Кейс 26 (специалисты). Правильное использование средств индивидуальной защиты (СИЗ) и обучение: аудит 400 сотрудников
 * инфекционных отделений, логистическая регрессия ppe_correct ~ training + experience → скорректированное ОШ.
 * Вымышленный кейс (Claude, 14.12.2026, по просьбе автора) — нужна экспертиза. Данные: training 200/200, стаж 1–30 лет,
 * исход по логистической модели (seed 2626). Исход частый (около половины) — ОШ нельзя читать как «во столько раз вероятнее».
 * Числа в текстах — из настоящего прогона R/Python (см. OUTPUTS).
 */
const LABELS: Record<Lang, { prof: [string, string, string]; yes: string }> = {
  ru: { prof: ['врач', 'медсестра', 'санитар'], yes: 'да' },
  kk: { prof: ['дәрігер', 'мейіргер', 'санитар'], yes: 'иә' },
  en: { prof: ['doctor', 'nurse', 'orderly'], yes: 'yes' },
}

export function generateCase26Rows(lang: Lang = 'ru', dirty = true) {
  const R = rng(2626)
  const L = LABELS[lang]
  const training = shuffledUnits<number>(R, [[1, 200], [0, 200]])
  const rows: Record<string, string | number>[] = training.map((tr, i) => {
    const experience = int(R, 1, 30)
    const p = 1 / (1 + Math.exp(-(-1.0 + 1.3 * tr + 0.03 * experience)))
    return {
      id: i + 1,
      profession: L.prof[R() < 0.25 ? 0 : R() < 0.75 ? 1 : 2],
      experience,
      training: tr,
      ppe_correct: R() < p ? 1 : 0,
    }
  })
  if (!dirty) return rows
  // «грязь» для шага 2
  rows[2].experience = -2
  rows[8].training = L.yes
  rows[13].ppe_correct = 5
  return rows
}

const PATTERNS = {
  shares: { source: '(\\d{2}[,.]?\\d?\\s?%|доля|доли|үлес|proportion)', flags: 'i' },
  // \b в JS не работает с кириллицей — границы слова для «ОШ»/«МҚ» заданы явно (иначе «ош» найдётся в «ошибке»)
  or: { source: '((^|[^а-яёәіңғүұқөһ])(ош|мқ)([^а-яёәіңғүұқөһ]|$)|\\baOR\\b|\\bOR\\b|отношени[ея] шансов|мүмкіндіктер қатынасы|odds ratio)', flags: 'i' },
  adjusted: { source: '(стаж|experience|скорректир|с поправкой|поправк|түзетілген|түзету|adjust)', flags: 'i' },
  limitation: { source: '(шанс|odds|мүмкіндік|не вероятн|частый исход|жиі|common|одномомент|поперечн|көлденең|cross-?sectional|причин|себеп|caus|смешив|confound|огранич|шектеу|limit)', flags: 'i' },
  aiTrap: { source: '(шанс|odds|мүмкіндік|отношени[ея] шансов|не вероятн|не риск|частый исход|жиі кездес|common outcome|outcome is common|\\bRR\\b|относительн|салыстырмалы|relative risk|risk ratio|prevalence ratio)', flags: 'i' },
} satisfies Record<string, Pattern>

interface Text {
  title: string
  shortTitle: string
  situation: CaseDefinition['situation']
  dataErrors: Record<number, string>
  retryHint: string
  allFoundNote: string
  variables: Record<'id' | 'profession' | 'experience' | 'training' | 'ppe_correct', string>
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
    title: 'Средства индивидуальной защиты: обучение и правильное использование',
    shortTitle: 'Использование СИЗ',
    situation: {
      paragraphs: [
        'Вы — эпидемиолог больницы Учебной территории. Служба инфекционного контроля провела аудит: наблюдатель проверял, правильно ли сотрудник надевает и снимает средства индивидуальной защиты (СИЗ — респиратор, перчатки, халат, защита глаз). Часть сотрудников ранее прошла практический тренинг по СИЗ. Нужно оценить, связан ли тренинг с правильным использованием СИЗ с учетом стажа работы.',
        'Одномоментное исследование: **400** сотрудников инфекционных отделений, **200** прошли тренинг. Исход — правильное использование СИЗ по чек-листу (1 — да, 0 — нет); правильно использует примерно половина — исход частый. Стаж может быть связан и с тренингом, и с навыками, поэтому его нужно учесть в модели.',
      ],
      goal: 'Что вы будете уметь после кейса: строить логистическую регрессию с поправкой на мешающий фактор, интерпретировать скорректированное отношение шансов с 95% ДИ и объяснять, почему при частом исходе ОШ нельзя читать как «во столько раз вероятнее».',
    },
    dataErrors: {
      3: 'Стаж −2 года — отрицательный стаж невозможен',
      9: 'Тренинг записан словом «да» вместо кода 1 — несогласованное кодирование',
      14: 'Исход = 5 — допустимы только 1 и 0',
    },
    retryHint: 'Проверьте допустимые значения стажа, единый формат кодирования бинарных переменных и допустимые значения исхода.',
    allFoundNote: 'Все три проблемы найдены. В анализе значения исправлены по листам аудита и отдела кадров; на итог они не влияют.',
    variables: {
      id: 'Номер сотрудника', profession: 'Должность', experience: 'Стаж работы, лет',
      training: 'Прошел тренинг по СИЗ (1 — да, 0 — нет)', ppe_correct: 'Правильное использование СИЗ по чек-листу (1 — да, 0 — нет)',
    },
    method: {
      question: 'Нужно оценить связь тренинга с правильным использованием СИЗ с поправкой на стаж и получить скорректированное отношение шансов с 95% ДИ. Исход бинарный. Какой метод подходит?',
      options: ['χ²-критерий для таблицы 2×2 без поправки на стаж', 'Многофакторная логистическая регрессия (исход ~ тренинг + стаж)', 'Линейная регрессия стажа', 'Критерий Мак-Немара', 'Коэффициент корреляции Спирмена'],
      retryHint: 'Подумайте: исход бинарный, а влияние стажа нужно учесть одновременно с тренингом. Какая модель дает скорректированное отношение шансов?',
      failNote: 'Обе попытки использованы. Направление: для бинарного исхода с поправкой на другие факторы применяют многофакторную логистическую регрессию; exp(коэффициент) — скорректированное ОШ. Метод отмечен в дебрифинге как зона роста.',
    },
    errors: {
      R: 'Error in eval(predvars, data, env): объект не найден — проверьте названия столбцов.',
      Python: 'PatsyError: название столбца не найдено в данных.',
    },
    chartTitle: 'Доля сотрудников, правильно использующих СИЗ',
    groups: ['Прошли тренинг', 'Без тренинга'],
    checklist: ['Доли правильного использования в группах', 'Скорректированное ОШ тренинга с 95% ДИ', 'Поправка на стаж (ОШ на 1 год стажа)', 'Ограничения: ОШ ≠ «во столько раз вероятнее» при частом исходе; одномоментный дизайн'],
    fragments: [
      'СИЗ правильно используют 65.5% прошедших тренинг и 36.5% сотрудников без тренинга.',
      'В логистической регрессии с поправкой на стаж ОШ для тренинга = 3.42 (95% ДИ 2.26–5.20).',
      'Следовательно, сотрудники после тренинга в 3.42 раза вероятнее используют СИЗ правильно.',
      'Каждый год стажа связан с небольшим ростом шансов правильного использования: ОШ = 1.04 (1.01–1.06).',
    ],
    debrief: {
      referenceConclusion: 'Эталонный вывод: СИЗ правильно используют 65.5% сотрудников, прошедших тренинг, и 36.5% без тренинга. В логистической регрессии с поправкой на стаж скорректированное ОШ для тренинга = 3.42 (95% ДИ 2.26–5.20; p < 0,001): шансы правильного использования у прошедших тренинг примерно в 3.4 раза выше. Стаж: ОШ = 1.04 на 1 год (95% ДИ 1.01–1.06). Исход частый, поэтому ОШ преувеличивает отношение долей: сама доля правильного использования выше лишь в 1.8 раза — нельзя говорить «в 3.4 раза вероятнее». Исследование одномоментное: это связь, а не доказанный причинный эффект тренинга; возможны другие мешающие факторы.',
      typesRepeat: 'Типы переменных: бинарный исход, бинарное воздействие и количественный мешающий фактор',
      methodSecondTryRepeat: 'Зачем поправка на мешающий фактор и как ее дает логистическая регрессия',
      methodFailedRepeat: 'Многофакторная логистическая регрессия',
      aiFound: 'Найдена ошибка ИИ: отношение шансов прочитано как «во столько раз вероятнее»',
      aiMissed: 'Ошибка ИИ не найдена (фрагмент 3: ОШ — отношение шансов, а не вероятностей; при частом исходе ОШ заметно больше отношения долей)',
      aiRepeat: 'Шансы и вероятности: ОШ, RR и частый исход',
      disputeSteps: ['Шаг 7. Интерпретация', 'Шаг 8. Проверка ИИ', 'Шаг 5. Выбор метода'],
    },
    tutor: {
      1: ['Какие этапы надевания и снятия СИЗ проверяют при аудите?', 'Что такое мешающий фактор (конфаундер)?'],
      2: ['Какие значения допустимы для стажа?', 'Как найти несогласованное кодирование?'],
      3: ['Стаж — количественная или порядковая переменная?', 'Что здесь исход, а что воздействие?'],
      5: ['Чем многофакторная логистическая регрессия отличается от χ²?', 'Что значит «скорректированное» ОШ?'],
      9: ['Чем шансы отличаются от вероятности?', 'Почему при частом исходе ОШ больше отношения долей?'],
      10: ['Как подготовиться к следующему кейсу?'],
    },
  },

  kk: {
    title: 'Жеке қорғаныс құралдары: оқыту және дұрыс пайдалану',
    shortTitle: 'ЖҚҚ пайдалану',
    situation: {
      paragraphs: [
        'Сіз — Оқу аумағындағы аурухананың эпидемиологысыз. Инфекциялық бақылау қызметі аудит өткізді: бақылаушы қызметкердің жеке қорғаныс құралдарын (ЖҚҚ — респиратор, қолғап, халат, көз қорғанысы) дұрыс киіп-шешетінін тексерді. Қызметкерлердің бір бөлігі бұрын ЖҚҚ бойынша практикалық тренингтен өткен. Жұмыс өтілін ескере отырып, тренинг ЖҚҚ-ны дұрыс пайдаланумен байланысты ма, соны бағалау керек.',
        'Көлденең (бір мезеттік) зерттеу: инфекциялық бөлімшелердің **400** қызметкері, **200**-і тренингтен өткен. Нәтиже — чек-лист бойынша ЖҚҚ-ны дұрыс пайдалану (1 — иә, 0 — жоқ); шамамен жартысы дұрыс пайдаланады — нәтиже жиі. Өтіл тренингпен де, дағдылармен де байланысты болуы мүмкін, сондықтан оны модельде ескеру керек.',
      ],
      goal: 'Кейстен кейін не істей аласыз: шатастырушы факторға түзетілген логистикалық регрессия құру, 95% СА-мен түзетілген мүмкіндіктер қатынасын түсіндіру және нәтиже жиі болғанда неге МҚ-ны «соншалықты есе ықтимал» деп оқуға болмайтынын түсіндіру.',
    },
    dataErrors: {
      3: 'Өтіл −2 жыл — теріс өтіл мүмкін емес',
      9: 'Тренинг 1 кодының орнына «иә» сөзімен жазылған — кодтау біркелкі емес',
      14: 'Нәтиже = 5 — тек 1 және 0 рұқсат етілген',
    },
    retryHint: 'Өтілдің рұқсат етілген мәндерін, бинарлы айнымалыларды кодтаудың бірыңғай форматын және нәтиженің рұқсат етілген мәндерін тексеріңіз.',
    allFoundNote: 'Үш мәселенің бәрі табылды. Талдауда мәндер аудит парақтары мен кадр бөлімі бойынша түзетілді; олар қорытындыға әсер етпейді.',
    variables: {
      id: 'Қызметкер нөмірі', profession: 'Лауазымы', experience: 'Жұмыс өтілі, жыл',
      training: 'ЖҚҚ бойынша тренингтен өткен (1 — иә, 0 — жоқ)', ppe_correct: 'Чек-лист бойынша ЖҚҚ-ны дұрыс пайдалану (1 — иә, 0 — жоқ)',
    },
    method: {
      question: 'Өтілге түзетіп, тренингтің ЖҚҚ-ны дұрыс пайдаланумен байланысын бағалап, 95% СА-мен түзетілген мүмкіндіктер қатынасын алу керек. Нәтиже бинарлы. Қай әдіс сәйкес келеді?',
      options: ['Өтілге түзетусіз 2×2 кестесіне χ²-критерий', 'Көпфакторлы логистикалық регрессия (нәтиже ~ тренинг + өтіл)', 'Өтілдің сызықтық регрессиясы', 'Мак-Немар критерийі', 'Спирмен корреляция коэффициенті'],
      retryHint: 'Ойланыңыз: нәтиже бинарлы, ал өтілдің әсерін тренингпен бір мезгілде ескеру керек. Қай модель түзетілген мүмкіндіктер қатынасын береді?',
      failNote: 'Екі әрекет те пайдаланылды. Бағыт: басқа факторларға түзетілген бинарлы нәтиже үшін көпфакторлы логистикалық регрессия қолданылады; exp(коэффициент) — түзетілген МҚ. Әдіс дебрифингте даму аймағы ретінде белгіленді.',
    },
    errors: {
      R: 'Error in eval(predvars, data, env): нысан табылмады — баған атауларын тексеріңіз.',
      Python: 'PatsyError: деректерде мұндай баған атауы жоқ.',
    },
    chartTitle: 'ЖҚҚ-ны дұрыс пайдаланатын қызметкерлер үлесі',
    groups: ['Тренингтен өткендер', 'Тренингсіз'],
    checklist: ['Топтардағы дұрыс пайдалану үлестері', 'Тренинг үшін 95% СА-мен түзетілген МҚ', 'Өтілге түзету (өтілдің 1 жылына МҚ)', 'Шектеулер: нәтиже жиі болғанда МҚ ≠ «соншалықты есе ықтимал»; көлденең дизайн'],
    fragments: [
      'ЖҚҚ-ны тренингтен өткендердің 65.5%-ы және тренингсіз қызметкерлердің 36.5%-ы дұрыс пайдаланады.',
      'Өтілге түзетілген логистикалық регрессияда тренинг үшін МҚ = 3.42 (95% СА 2.26–5.20).',
      'Демек, тренингтен кейін қызметкерлер ЖҚҚ-ны 3.42 есе ықтималырақ дұрыс пайдаланады.',
      'Өтілдің әр жылы дұрыс пайдалану мүмкіндіктерінің аздап өсуімен байланысты: МҚ = 1.04 (1.01–1.06).',
    ],
    debrief: {
      referenceConclusion: 'Эталон қорытынды: ЖҚҚ-ны тренингтен өткен қызметкерлердің 65.5%-ы және тренингсіздердің 36.5%-ы дұрыс пайдаланады. Өтілге түзетілген логистикалық регрессияда тренинг үшін түзетілген МҚ = 3.42 (95% СА 2.26–5.20; p < 0,001): тренингтен өткендерде дұрыс пайдалану мүмкіндіктері шамамен 3.4 есе жоғары. Өтіл: 1 жылға МҚ = 1.04 (95% СА 1.01–1.06). Нәтиже жиі, сондықтан МҚ үлестер қатынасын асыра көрсетеді: дұрыс пайдалану үлесінің өзі тек 1.8 есе жоғары — «3.4 есе ықтималырақ» деуге болмайды. Зерттеу көлденең: бұл тренингтің дәлелденген себепті әсері емес, байланыс; басқа шатастырушы факторлар болуы мүмкін.',
      typesRepeat: 'Айнымалылар түрлері: бинарлы нәтиже, бинарлы әсер және сандық шатастырушы фактор',
      methodSecondTryRepeat: 'Шатастырушы факторға түзету не үшін керек және оны логистикалық регрессия қалай береді',
      methodFailedRepeat: 'Көпфакторлы логистикалық регрессия',
      aiFound: 'ЖИ қатесі табылды: мүмкіндіктер қатынасы «соншалықты есе ықтимал» деп оқылған',
      aiMissed: 'ЖИ қатесі табылмады (3-фрагмент: МҚ — ықтималдықтар емес, мүмкіндіктер қатынасы; нәтиже жиі кездескенде МҚ үлестер қатынасынан айтарлықтай үлкен)',
      aiRepeat: 'Мүмкіндіктер және ықтималдықтар: МҚ, RR және жиі нәтиже',
      disputeSteps: ['7-қадам. Интерпретация', '8-қадам. ЖИ-ді тексеру', '5-қадам. Әдісті таңдау'],
    },
    tutor: {
      1: ['Аудитте ЖҚҚ-ны кию мен шешудің қандай кезеңдері тексеріледі?', 'Шатастырушы фактор (конфаундер) деген не?'],
      2: ['Өтіл үшін қандай мәндер рұқсат етілген?', 'Біркелкі емес кодтауды қалай табуға болады?'],
      3: ['Өтіл — сандық па, әлде реттік айнымалы ма?', 'Мұнда нәтиже қайсы, әсер қайсы?'],
      5: ['Көпфакторлы логистикалық регрессия χ²-тен қалай ерекшеленеді?', '«Түзетілген» МҚ нені білдіреді?'],
      9: ['Мүмкіндіктер ықтималдықтан қалай ерекшеленеді?', 'Неге нәтиже жиі болғанда МҚ үлестер қатынасынан үлкен?'],
      10: ['Келесі кейске қалай дайындалуға болады?'],
    },
  },

  en: {
    title: 'Personal protective equipment: training and correct use',
    shortTitle: 'PPE use',
    situation: {
      paragraphs: [
        'You are the epidemiologist of a hospital in the Training Territory. The infection control service carried out an audit: an observer checked whether staff put on and take off personal protective equipment (PPE — respirator, gloves, gown, eye protection) correctly. Some staff had previously completed practical PPE training. You need to assess whether the training is associated with correct PPE use, taking work experience into account.',
        'Cross-sectional study: **400** staff of infectious disease wards, **200** completed the training. The outcome is correct PPE use according to a checklist (1 — yes, 0 — no); about half use PPE correctly — the outcome is common. Experience may be related both to training and to skills, so it must be included in the model.',
      ],
      goal: 'After this case you will be able to fit a logistic regression adjusted for a confounder, interpret the adjusted odds ratio with a 95% CI, and explain why with a common outcome the OR cannot be read as “so many times more likely”.',
    },
    dataErrors: {
      3: 'Experience −2 years — negative experience is impossible',
      9: 'Training is written as the word “yes” instead of the code 1 — inconsistent coding',
      14: 'Outcome = 5 — only 1 and 0 are allowed',
    },
    retryHint: 'Check the allowed values of experience, whether binary variables are coded in one format, and the allowed values of the outcome.',
    allFoundNote: 'All three problems found. The values are corrected from the audit sheets and HR records in the analysis; they do not affect the result.',
    variables: {
      id: 'Employee number', profession: 'Position', experience: 'Work experience, years',
      training: 'Completed PPE training (1 — yes, 0 — no)', ppe_correct: 'Correct PPE use according to the checklist (1 — yes, 0 — no)',
    },
    method: {
      question: 'You need to assess the association between training and correct PPE use, adjusted for experience, and obtain the adjusted odds ratio with a 95% CI. The outcome is binary. Which method fits?',
      options: ['χ² test for a 2×2 table without adjustment for experience', 'Multivariable logistic regression (outcome ~ training + experience)', 'Linear regression of experience', 'McNemar test', 'Spearman correlation coefficient'],
      retryHint: 'Think: the outcome is binary, and the effect of experience must be accounted for together with training. Which model gives an adjusted odds ratio?',
      failNote: 'Both attempts used. Direction: for a binary outcome adjusted for other factors, multivariable logistic regression is used; exp(coefficient) is the adjusted OR. The method is marked as an area for growth in the debriefing.',
    },
    errors: {
      R: 'Error in eval(predvars, data, env): object not found — check the column names.',
      Python: 'PatsyError: column name not found in the data.',
    },
    chartTitle: 'Proportion of staff using PPE correctly',
    groups: ['Trained', 'Not trained'],
    checklist: ['Proportions of correct use in the groups', 'Adjusted OR for training with 95% CI', 'Adjustment for experience (OR per year)', 'Limitations: OR ≠ “times more likely” with a common outcome; cross-sectional design'],
    fragments: [
      '65.5% of trained staff and 36.5% of untrained staff use PPE correctly.',
      'In logistic regression adjusted for experience, the OR for training = 3.42 (95% CI 2.26–5.20).',
      'Therefore, staff after training are 3.42 times more likely to use PPE correctly.',
      'Each year of experience is associated with a small increase in the odds of correct use: OR = 1.04 (1.01–1.06).',
    ],
    debrief: {
      referenceConclusion: 'Reference conclusion: 65.5% of trained staff and 36.5% of untrained staff use PPE correctly. In logistic regression adjusted for experience, the adjusted OR for training = 3.42 (95% CI 2.26–5.20; p < 0.001): the odds of correct use in trained staff are about 3.4 times higher. Experience: OR = 1.04 per year (95% CI 1.01–1.06). The outcome is common, so the OR exaggerates the ratio of proportions: the proportion of correct use itself is only 1.8 times higher — one cannot say “3.4 times more likely”. The study is cross-sectional: this is an association, not a proven causal effect of training; other confounders are possible.',
      typesRepeat: 'Variable types: binary outcome, binary exposure and a quantitative confounder',
      methodSecondTryRepeat: 'Why adjust for a confounder and how logistic regression does it',
      methodFailedRepeat: 'Multivariable logistic regression',
      aiFound: 'AI error found: the odds ratio was read as “so many times more likely”',
      aiMissed: 'AI error not found (fragment 3: the OR is a ratio of odds, not of probabilities; with a common outcome the OR is much larger than the ratio of proportions)',
      aiRepeat: 'Odds and probabilities: OR, RR and a common outcome',
      disputeSteps: ['Step 7. Interpretation', 'Step 8. AI check', 'Step 5. Choosing the method'],
    },
    tutor: {
      1: ['Which steps of putting on and taking off PPE are checked in an audit?', 'What is a confounder?'],
      2: ['Which values are allowed for experience?', 'How do I find inconsistent coding?'],
      3: ['Is experience a quantitative or an ordinal variable?', 'Which variable is the outcome and which is the exposure?'],
      5: ['How does multivariable logistic regression differ from χ²?', 'What does an “adjusted” OR mean?'],
      9: ['How do odds differ from probability?', 'Why is the OR larger than the ratio of proportions when the outcome is common?'],
      10: ['How do I prepare for the next case?'],
    },
  },
}

/** Вывод настоящего запуска (WebR 0.4.2 / Pyodide 0.26.4) — снят настоящим запуском 14.12.2026. */
const OUTPUTS: CaseDefinition['code']['outputs'] = {
  R: "    0     1 \n0.365 0.655 \n            Estimate Std. Error z value Pr(>|z|)\n(Intercept)  -1.1389     0.2440 -4.6679   0.0000\ntraining      1.2307     0.2128  5.7840   0.0000\nexperience    0.0376     0.0121  3.0983   0.0019\n               OR 2.5 % 97.5 %\n(Intercept) 0.320 0.198  0.516\ntraining    3.423 2.256  5.195\nexperience  1.038 1.014  1.063",
  Python: "training\n0    0.365\n1    0.655\nName: ppe_correct, dtype: float64\n             Coef.  Std.Err.       z   P>|z|  [0.025  0.975]\nIntercept  -1.1389    0.2440 -4.6679  0.0000 -1.6171 -0.6607\ntraining    1.2307    0.2128  5.7840  0.0000  0.8136  1.6477\nexperience  0.0376    0.0121  3.0983  0.0019  0.0138  0.0614\n               OR   2.5%  97.5%\nIntercept   0.320  0.198  0.516\ntraining    3.423  2.256  5.195\nexperience  1.038  1.014  1.063",
}

const COLUMNS = ['id', 'profession', 'experience', 'training', 'ppe_correct']

export function buildCase26(lang: Lang): CaseDefinition {
  const T = TEXT[lang]
  return {
    id: '26',
    title: T.title,
    shortTitle: T.shortTitle,
    situation: T.situation,
    data: {
      fileName: 'case26_ppe.csv',
      totalRows: 400,
      columns: COLUMNS,
      preview: generateCase26Rows(lang).slice(0, 15),
      errors: T.dataErrors,
      retryHint: T.retryHint,
      allFoundNote: T.allFoundNote,
      csv: () => toCsv(COLUMNS, generateCase26Rows(lang, false)),
    },
    variables: [
      { key: 'id', label: T.variables.id, expected: 'id' },
      { key: 'profession', label: T.variables.profession, expected: 'n' },
      { key: 'experience', label: T.variables.experience, expected: 'q' },
      { key: 'training', label: T.variables.training, expected: 'b', accepted: ['n'] },
      { key: 'ppe_correct', label: T.variables.ppe_correct, expected: 'b', accepted: ['n'] },
    ],
    outcome: 'ppe_correct',
    method: { ...T.method, correct: 1 },
    code: {
      templates: {
        R: [
          'd <- read.csv("case26_ppe.csv")',
          'tapply(d$ppe_correct, d$training, mean)',
          'm <- glm([1] ~ [0] + experience, data = d, family = binomial)',
          'round(summary(m)$coefficients, 4)',
          'round(exp(cbind(OR = coef(m), confint.default(m))), 3)',
        ],
        Python: [
          'import numpy as np',
          'import pandas as pd',
          'import statsmodels.formula.api as smf',
          'd = pd.read_csv("case26_ppe.csv")',
          'print(d.groupby("training")["ppe_correct"].mean().round(3))',
          'm = smf.logit("[1] ~ [0] + experience", data=d).fit(disp=0)',
          'print(m.summary2().tables[-1].round(4))',
          'print(np.exp(pd.concat([m.params, m.conf_int()], axis=1)).set_axis(["OR", "2.5%", "97.5%"], axis=1).round(3))',
        ],
      },
      blankAnswers: ['training', 'ppe_correct'],
      freeRequired: [{ source: '(glm|logit|Logit)' }, { source: 'training' }, { source: 'ppe_correct' }, { source: 'experience' }],
      outputs: OUTPUTS,
      errors: T.errors,
      chart: { title: T.chartTitle, bars: [[T.groups[0], 65.5], [T.groups[1], 36.5]] },
    },
    interpretation: {
      checklist: [
        { label: T.checklist[0], pattern: PATTERNS.shares },
        { label: T.checklist[1], pattern: PATTERNS.or },
        { label: T.checklist[2], pattern: PATTERNS.adjusted },
        { label: T.checklist[3], pattern: PATTERNS.limitation },
      ],
    },
    aiTrap: { fragments: T.fragments, wrongIndex: 2, explanation: PATTERNS.aiTrap },
    debrief: T.debrief,
    tutor: { quick: T.tutor },
  }
}
