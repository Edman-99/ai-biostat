import type { Lang } from '@/api/types'
import type { CaseDefinition, Pattern } from '@/domain/cases/CaseDefinition'
import { int, rng } from '../shared/synthetic'
import { toCsv } from '@/domain/analysis/Dataset'

/**
 * Кейс 42 (ОП «Стоматология»). Обучение гигиене полости рта: индекс OHI-S у одних и тех же подростков до урока
 * и через 1 месяц — парный t-критерий, средняя разность с 95% ДИ.
 * Вымышленный кейс (Claude, 26.11.2026) — нужна экспертиза (биостатистик + методист), KZ — вычитка носителем.
 * Генерация: rng(4242), n = 40; до = N(2,6; 0,6), ограничено 1,2–4,5; разность до−после = N(0,9; 0,6);
 * после ограничено 0–6; один знак после запятой.
 * Эталон (scipy 1.18, ttest_rel): среднее до 2,510, после 1,695; средняя разность 0,815 (SD 0,579);
 * t = 8,9036; df = 39; p = 6,16e-11; 95% ДИ 0,630–1,000. Индекс снизился у 36 из 40 (90%), не снизился у 4.
 * Shapiro–Wilk для разностей p = 0,073 (допущение нормальности приемлемо).
 */
const SEX: Record<Lang, { m: string; f: string }> = { ru: { m: 'М', f: 'Ж' }, kk: { m: 'Е', f: 'Ә' }, en: { m: 'M', f: 'F' } }
const r1 = (x: number) => Math.round(x * 10) / 10

export function generateCase42Rows(lang: Lang = 'ru', dirty = true) {
  const R = rng(4242)
  const normal = () => { const u = Math.max(R(), 1e-9), v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }
  const rows = Array.from({ length: 40 }, (_, i) => {
    const before = r1(Math.min(4.5, Math.max(1.2, 2.6 + 0.6 * normal())))
    const after = r1(Math.min(6, Math.max(0, before - (0.9 + 0.6 * normal()))))
    const age = int(R, 13, 16)
    const sex = R() < 0.5 ? SEX[lang].m : SEX[lang].f
    return { id: i + 1, age, sex, ohis_before: before, ohis_after: after }
  })
  if (!dirty) return rows
  // «грязь» для шага 2
  rows[2].ohis_before = 9.5
  rows[6].ohis_after = -0.4
  rows[10].age = 150
  return rows
}

const PATTERNS = {
  means: { source: '(2[,.]51?|1[,.]7|1[,.]69)|средн\\S* (индекс|знач|балл)|орташа|mean (index|OHI|score)', flags: 'i' },
  difference: { source: '(разност|разниц|снизил|снижен|айырма|төмендеді|төмендеу|difference|decrease|reduc|0[,.]8|доверит|интервал|сенім|confidence|95\\s?%)', flags: 'i' },
  test: { source: '(t\\s*=|8[,.]9|df\\s*=|p\\s*[=<]|степен\\S* свобод|еркіндік)', flags: 'i' },
  limitation: { source: '(контрольн|сравнительн|группы сравнения|регресси\\S* к средн|эффект наблюд|причин|огранич|бақылау тоб|салыстыру тоб|орташаға регресси|себеп|шектеу|control group|comparison group|regression to the mean|Hawthorne|caus|limit)', flags: 'i' },
  aiTrap: { source: '(в среднем|средн\\S* (разност|изменени|снижени)|у кажд|не у всех|у некоторых|индивидуал|орташа|әрқайсы|әр жасөспірім|барлығында емес|кейбір|жеке|on average|\\baverage\\b|mean (difference|change|decrease)|\\beach\\b|not every|individual|\\bvar(y|ies|ied)\\b)', flags: 'i' },
} satisfies Record<string, Pattern>

interface Text {
  title: string
  shortTitle: string
  situation: CaseDefinition['situation']
  dataErrors: Record<number, string>
  retryHint: string
  allFoundNote: string
  variables: Record<'id' | 'age' | 'sex' | 'before' | 'after', string>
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
    title: 'Обучение гигиене полости рта: индекс OHI-S до и через месяц',
    shortTitle: 'Гигиена полости рта',
    situation: {
      paragraphs: [
        'Вы — врач-стоматолог-гигиенист Учебной территории. В одной из школ провели урок гигиены полости рта: подросткам показали технику чистки зубов и выдали памятку. Руководитель стоматологической службы просит оценить, изменилось ли гигиеническое состояние полости рта через месяц.',
        'У **40** подростков 13–16 лет до урока и через 1 месяц определили индекс гигиены OHI-S (Simplified Oral Hygiene Index, Грин–Вермиллион): 0 — отличная гигиена, 6 — очень плохая; учитываются зубной налёт (dental plaque) и зубной камень (calculus). Оба измерения выполнены у одних и тех же подростков; контрольной группы нет.',
      ],
      goal: 'Что вы будете уметь после кейса: распознавать зависимые (парные) измерения, применять парный t-критерий (paired t-test), рассчитывать среднюю разность с 95% ДИ и понимать, что средняя разность не описывает изменение у каждого участника.',
    },
    dataErrors: {
      3: 'OHI-S до урока = 9,5 — индекс не бывает больше 6',
      7: 'OHI-S через месяц = −0,4 — индекс не бывает отрицательным',
      11: 'Возраст 150 лет — опечатка (вероятно, 15)',
    },
    retryHint: 'Проверьте допустимый диапазон индекса OHI-S (0–6) и возраст подростков.',
    allFoundNote: 'Все три проблемы найдены. В анализе значения исправлены по карте стоматологического осмотра; на итог они не влияют.',
    variables: {
      id: 'Номер подростка', age: 'Возраст, лет', sex: 'Пол',
      before: 'Индекс OHI-S до урока, баллы (0–6)', after: 'Индекс OHI-S через 1 месяц, баллы (0–6)',
    },
    method: {
      question: 'Нужно оценить, изменился ли индекс OHI-S у одних и тех же подростков через месяц после урока гигиены. Какой метод подходит?',
      options: [
        't-критерий для независимых групп («до» и «после» как две группы)',
        'Парный t-критерий (paired t-test) для зависимых измерений',
        'χ²-критерий',
        'Критерий Манна–Уитни (Mann–Whitney U)',
        'Корреляция Пирсона между индексом до и после',
      ],
      retryHint: 'Подумайте: это разные подростки или одни и те же? Что сравнивается — доли или средние значения количественного показателя?',
      failNote: 'Обе попытки использованы. Направление: два измерения количественного показателя у одних и тех же людей — зависимые (парные) данные; при примерно нормальном распределении разностей применяют парный t-критерий. Метод отмечен в дебрифинге как зона роста.',
    },
    errors: {
      R: 'Error in t.test.default(...): not enough \'x\' observations — столбец не найден.',
      Python: 'KeyError: столбец не найден в таблице.',
    },
    chartTitle: 'Изменение индекса OHI-S через месяц',
    bars: ['Индекс снизился', 'Индекс не снизился'],
    checklist: ['Средний индекс OHI-S до урока и через месяц', 'Средняя разность и её 95% ДИ', 'Статистика t, число степеней свободы и p-значение', 'Ограничение: нет контрольной группы — изменение нельзя целиком приписать уроку'],
    fragments: [
      'Средний индекс OHI-S снизился с 2,51 до 1,70 балла.',
      'Парный t-критерий: t = 8,90; df = 39; p < 0,001; средняя разность 0,82 балла (95% ДИ 0,63–1,00).',
      'Значит, у каждого подростка индекс гигиены снизился на 0,82 балла.',
      'Чтобы оценить эффект самого урока, нужна группа сравнения без обучения.',
    ],
    debrief: {
      referenceConclusion: 'Эталонный вывод: средний индекс OHI-S снизился с 2,51 балла до урока до 1,70 балла через месяц; средняя разность — 0,82 балла (95% ДИ 0,63–1,00; парный t-критерий: t = 8,90; df = 39; p < 0,001). Гигиеническое состояние в среднем улучшилось, но не у всех: у 4 из 40 подростков индекс не снизился. Ограничение: контрольной группы нет, поэтому часть изменения может объясняться эффектом наблюдения, сезонными причинами или регрессией к среднему — приписывать всё улучшение уроку нельзя.',
      typesRepeat: 'Типы переменных: количественный индекс, измеренный дважды у одних и тех же людей',
      methodSecondTryRepeat: 'Парный t-критерий для зависимых измерений',
      methodFailedRepeat: 'Зависимые и независимые выборки; парный t-критерий',
      aiFound: 'Найдена ошибка ИИ: средняя разность выдана за изменение у каждого подростка',
      aiMissed: 'Ошибка ИИ не найдена (фрагмент 3: 0,82 — средняя разность; у каждого подростка изменение своё, у 4 из 40 индекс не снизился)',
      aiRepeat: 'Средняя разность и индивидуальные изменения',
      disputeSteps: ['Шаг 7. Интерпретация', 'Шаг 8. Проверка ИИ', 'Шаг 5. Выбор метода'],
    },
    tutor: {
      1: ['Что показывает индекс гигиены OHI-S?', 'Чем зубной налёт отличается от зубного камня?'],
      2: ['Какие значения индекса OHI-S допустимы?', 'Как найти невозможные значения в таблице?'],
      3: ['Индекс OHI-S — какой это тип переменной?', 'Что здесь исход, если измерений два?'],
      5: ['Чем зависимые выборки отличаются от независимых?', 'Когда вместо парного t-критерия берут критерий Вилкоксона?'],
      6: ['Что делает аргумент paired = TRUE в t.test()?', 'Как рассчитать 95% ДИ для средней разности?'],
      9: ['Почему средняя разность не описывает каждого участника?', 'Что такое регрессия к среднему?'],
      10: ['Как подготовиться к следующему кейсу?'],
    },
  },

  kk: {
    title: 'Ауыз қуысының гигиенасына оқыту: оқытуға дейінгі және бір айдан кейінгі OHI-S индексі',
    shortTitle: 'Ауыз қуысының гигиенасы',
    situation: {
      paragraphs: [
        'Сіз — Оқу аумағының стоматолог-гигиенист дәрігерісіз. Мектептердің бірінде ауыз қуысының гигиенасы бойынша сабақ өтті: жасөспірімдерге тіс тазалау әдісі көрсетіліп, жадынама берілді. Стоматология қызметінің басшысы бір айдан кейін ауыз қуысының гигиеналық жағдайы өзгерді ме, соны бағалауды сұрайды.',
        '13–16 жастағы **40** жасөспірімде сабаққа дейін және 1 айдан кейін OHI-S гигиена индексі (Simplified Oral Hygiene Index, Грин–Вермиллион) анықталды: 0 — өте жақсы гигиена, 6 — өте нашар; тіс қақтары (dental plaque) мен тіс тасы (calculus) ескеріледі. Екі өлшеу де сол бір жасөспірімдерде жүргізілді; бақылау тобы жоқ.',
      ],
      goal: 'Кейстен кейін не істей аласыз: тәуелді (жұптық) өлшемдерді тану, жұптық t-критерийді (paired t-test) қолдану, орташа айырманы 95% СА-мен есептеу және орташа айырма әр қатысушының өзгерісін сипаттамайтынын түсіну.',
    },
    dataErrors: {
      3: 'Сабаққа дейінгі OHI-S = 9,5 — индекс 6-дан жоғары болмайды',
      7: 'Бір айдан кейінгі OHI-S = −0,4 — индекс теріс болмайды',
      11: 'Жасы 150 жыл — қате басылған (шамасы, 15)',
    },
    retryHint: 'OHI-S индексінің рұқсат етілген ауқымын (0–6) және жасөспірімдердің жасын тексеріңіз.',
    allFoundNote: 'Үш мәселенің бәрі табылды. Талдауда мәндер стоматологиялық тексеру картасы бойынша түзетілді; олар қорытындыға әсер етпейді.',
    variables: {
      id: 'Жасөспірім нөмірі', age: 'Жасы, жыл', sex: 'Жынысы',
      before: 'Сабаққа дейінгі OHI-S индексі, балл (0–6)', after: '1 айдан кейінгі OHI-S индексі, балл (0–6)',
    },
    method: {
      question: 'Гигиена сабағынан кейін бір айдан соң сол бір жасөспірімдерде OHI-S индексі өзгерді ме, соны бағалау керек. Қай әдіс сәйкес келеді?',
      options: [
        'Тәуелсіз топтарға арналған t-критерий («дейін» және «кейін» екі топ ретінде)',
        'Тәуелді өлшемдерге арналған жұптық t-критерий (paired t-test)',
        'χ²-критерий',
        'Манн–Уитни критерийі (Mann–Whitney U)',
        'Дейінгі және кейінгі индекс арасындағы Пирсон корреляциясы',
      ],
      retryHint: 'Ойланыңыз: бұлар әртүрлі жасөспірімдер ме, әлде сол біреулер ме? Не салыстырылады — үлестер ме, әлде сандық көрсеткіштің орташа мәндері ме?',
      failNote: 'Екі әрекет те пайдаланылды. Бағыт: сол бір адамдардағы сандық көрсеткіштің екі өлшемі — тәуелді (жұптық) деректер; айырмалар шамамен қалыпты таралса, жұптық t-критерий қолданылады. Әдіс дебрифингте даму аймағы ретінде белгіленді.',
    },
    errors: {
      R: 'Error in t.test.default(...): not enough \'x\' observations — баған табылмады.',
      Python: 'KeyError: кестеде мұндай баған жоқ.',
    },
    chartTitle: 'Бір айдан кейінгі OHI-S индексінің өзгерісі',
    bars: ['Индекс төмендеді', 'Индекс төмендемеді'],
    checklist: ['Сабаққа дейінгі және бір айдан кейінгі орташа OHI-S индексі', 'Орташа айырма және оның 95% СА', 't статистикасы, еркіндік дәрежелерінің саны және p-мәні', 'Шектеу: бақылау тобы жоқ — өзгерісті толығымен сабаққа жатқызуға болмайды'],
    fragments: [
      'Орташа OHI-S индексі 2,51-ден 1,70 балға дейін төмендеді.',
      'Жұптық t-критерий: t = 8,90; df = 39; p < 0,001; орташа айырма 0,82 балл (95% СА 0,63–1,00).',
      'Демек, әр жасөспірімде гигиена индексі 0,82 балға төмендеді.',
      'Сабақтың өз әсерін бағалау үшін оқытылмаған салыстыру тобы қажет.',
    ],
    debrief: {
      referenceConclusion: 'Эталон қорытынды: орташа OHI-S индексі сабаққа дейінгі 2,51 балдан бір айдан кейін 1,70 балға дейін төмендеді; орташа айырма — 0,82 балл (95% СА 0,63–1,00; жұптық t-критерий: t = 8,90; df = 39; p < 0,001). Гигиеналық жағдай орташа есеппен жақсарды, бірақ барлығында емес: 40 жасөспірімнің 4-інде индекс төмендемеді. Шектеу: бақылау тобы жоқ, сондықтан өзгерістің бір бөлігі бақылау әсерімен, маусымдық себептермен немесе орташаға регрессиямен түсіндірілуі мүмкін — бүкіл жақсаруды сабаққа жатқызуға болмайды.',
      typesRepeat: 'Айнымалылар түрлері: сол бір адамдарда екі рет өлшенген сандық индекс',
      methodSecondTryRepeat: 'Тәуелді өлшемдерге арналған жұптық t-критерий',
      methodFailedRepeat: 'Тәуелді және тәуелсіз іріктемелер; жұптық t-критерий',
      aiFound: 'ЖИ қатесі табылды: орташа айырма әр жасөспірімнің өзгерісі ретінде берілді',
      aiMissed: 'ЖИ қатесі табылмады (3-фрагмент: 0,82 — орташа айырма; әр жасөспірімнің өзгерісі әртүрлі, 40-тың 4-інде индекс төмендемеді)',
      aiRepeat: 'Орташа айырма және жеке өзгерістер',
      disputeSteps: ['7-қадам. Интерпретация', '8-қадам. ЖИ-ді тексеру', '5-қадам. Әдісті таңдау'],
    },
    tutor: {
      1: ['OHI-S гигиена индексі нені көрсетеді?', 'Тіс қақтары тіс тасынан немен ерекшеленеді?'],
      2: ['OHI-S индексінің қандай мәндері рұқсат етілген?', 'Кестеден мүмкін емес мәндерді қалай табуға болады?'],
      3: ['OHI-S индексі — айнымалының қай түрі?', 'Екі өлшем болса, мұнда нәтиже (outcome) не?'],
      5: ['Тәуелді іріктемелер тәуелсіздерден немен ерекшеленеді?', 'Жұптық t-критерийдің орнына Уилкоксон критерийі қашан алынады?'],
      6: ['t.test() ішіндегі paired = TRUE аргументі не істейді?', 'Орташа айырмаға 95% СА қалай есептеледі?'],
      9: ['Неге орташа айырма әр қатысушыны сипаттамайды?', 'Орташаға регрессия деген не?'],
      10: ['Келесі кейске қалай дайындалуға болады?'],
    },
  },

  en: {
    title: 'Oral hygiene education: OHI-S index before and after one month',
    shortTitle: 'Oral hygiene',
    situation: {
      paragraphs: [
        'You are a dental hygienist of the Training Territory. A school held an oral hygiene lesson: adolescents were shown a toothbrushing technique and given a leaflet. The head of the dental service asks you to assess whether oral hygiene status changed one month later.',
        'In **40** adolescents aged 13–16, the Simplified Oral Hygiene Index (OHI-S, Greene–Vermillion) was measured before the lesson and 1 month later: 0 means excellent hygiene, 6 very poor; it accounts for dental plaque and calculus. Both measurements were taken in the same adolescents; there is no control group.',
      ],
      goal: 'After this case you will be able to recognise dependent (paired) measurements, apply the paired t-test, calculate the mean difference with a 95% CI, and understand that a mean difference does not describe the change in every participant.',
    },
    dataErrors: {
      3: 'OHI-S before the lesson = 9.5 — the index cannot exceed 6',
      7: 'OHI-S after one month = −0.4 — the index cannot be negative',
      11: 'Age of 150 years — a typo (probably 15)',
    },
    retryHint: 'Check the allowed range of the OHI-S index (0–6) and the adolescents’ age.',
    allFoundNote: 'All three problems found. The values are corrected from the dental examination records in the analysis; they do not affect the result.',
    variables: {
      id: 'Adolescent number', age: 'Age, years', sex: 'Sex',
      before: 'OHI-S before the lesson, points (0–6)', after: 'OHI-S after 1 month, points (0–6)',
    },
    method: {
      question: 'You need to assess whether the OHI-S index changed in the same adolescents one month after the hygiene lesson. Which method fits?',
      options: [
        'Independent-samples t-test (“before” and “after” as two groups)',
        'Paired t-test for dependent measurements',
        'χ² test',
        'Mann–Whitney U test',
        'Pearson correlation between the index before and after',
      ],
      retryHint: 'Think: are these different adolescents or the same ones? What is compared — proportions or means of a quantitative measure?',
      failNote: 'Both attempts used. Direction: two measurements of a quantitative measure in the same people are dependent (paired) data; if the differences are roughly normal, the paired t-test is used. The method is marked as an area for growth in the debriefing.',
    },
    errors: {
      R: 'Error in t.test.default(...): not enough \'x\' observations — column not found.',
      Python: 'KeyError: column not found in the table.',
    },
    chartTitle: 'Change in the OHI-S index after one month',
    bars: ['Index decreased', 'Index did not decrease'],
    checklist: ['Mean OHI-S before the lesson and after one month', 'Mean difference and its 95% CI', 't statistic, degrees of freedom and p-value', 'Limitation: no control group — the change cannot be attributed entirely to the lesson'],
    fragments: [
      'The mean OHI-S index decreased from 2.51 to 1.70 points.',
      'Paired t-test: t = 8.90; df = 39; p < 0.001; mean difference 0.82 points (95% CI 0.63–1.00).',
      'Therefore, the hygiene index of every adolescent decreased by 0.82 points.',
      'To assess the effect of the lesson itself, a comparison group without education is needed.',
    ],
    debrief: {
      referenceConclusion: 'Reference conclusion: the mean OHI-S index decreased from 2.51 points before the lesson to 1.70 points one month later; the mean difference is 0.82 points (95% CI 0.63–1.00; paired t-test: t = 8.90; df = 39; p < 0.001). Oral hygiene improved on average, but not for everyone: in 4 of 40 adolescents the index did not decrease. Limitation: there is no control group, so part of the change may be explained by the effect of being observed, seasonal factors or regression to the mean — the whole improvement cannot be attributed to the lesson.',
      typesRepeat: 'Variable types: a quantitative index measured twice in the same people',
      methodSecondTryRepeat: 'Paired t-test for dependent measurements',
      methodFailedRepeat: 'Dependent and independent samples; the paired t-test',
      aiFound: 'AI error found: the mean difference was presented as the change in each adolescent',
      aiMissed: 'AI error not found (fragment 3: 0.82 is the mean difference; the change is individual, and in 4 of 40 adolescents the index did not decrease)',
      aiRepeat: 'Mean difference and individual changes',
      disputeSteps: ['Step 7. Interpretation', 'Step 8. AI check', 'Step 5. Choice of method'],
    },
    tutor: {
      1: ['What does the OHI-S hygiene index show?', 'How does dental plaque differ from calculus?'],
      2: ['Which values of the OHI-S index are allowed?', 'How do I find impossible values in the table?'],
      3: ['What type of variable is the OHI-S index?', 'What is the outcome here if there are two measurements?'],
      5: ['How do dependent samples differ from independent ones?', 'When is the Wilcoxon test used instead of the paired t-test?'],
      6: ['What does the argument paired = TRUE do in t.test()?', 'How do I calculate a 95% CI for the mean difference?'],
      9: ['Why does the mean difference not describe every participant?', 'What is regression to the mean?'],
      10: ['How do I prepare for the next case?'],
    },
  },
}

// выводы сняты настоящим запуском в браузере (WebR 0.4.2 / Pyodide 0.26.4), 26.11.2026
const OUTPUTS: CaseDefinition['code']['outputs'] = {
  R: "[1] 2.510 1.695\n\n\tPaired t-test\n\ndata:  before and after\nt = 8.9036, df = 39, p-value = 6.164e-11\nalternative hypothesis: true mean difference is not equal to 0\n95 percent confidence interval:\n 0.6298509 1.0001491\nsample estimates:\nmean difference \n          0.815",
  Python: "2.51 1.695\n8.90359712542416 6.16379566454432e-11 39\n0.6298508889338059 1.0001491110661938",
}

const COLUMNS = ['id', 'age', 'sex', 'ohis_before', 'ohis_after']

export function buildCase42(lang: Lang): CaseDefinition {
  const T = TEXT[lang]
  return {
    id: '42',
    title: T.title,
    shortTitle: T.shortTitle,
    situation: T.situation,
    data: {
      fileName: 'case42_oral_hygiene.csv',
      totalRows: 40,
      columns: COLUMNS,
      preview: generateCase42Rows(lang).slice(0, 15),
      errors: T.dataErrors,
      retryHint: T.retryHint,
      allFoundNote: T.allFoundNote,
      csv: () => toCsv(COLUMNS, generateCase42Rows(lang, false)),
    },
    variables: [
      { key: 'id', label: T.variables.id, expected: 'id' },
      { key: 'age', label: T.variables.age, expected: 'q' },
      { key: 'sex', label: T.variables.sex, expected: 'n', accepted: ['b'] },
      { key: 'ohisBefore', label: T.variables.before, expected: 'q' },
      { key: 'ohisAfter', label: T.variables.after, expected: 'q' },
    ],
    // исход — индекс через месяц; индекс «до» тоже засчитывается (сравниваются два измерения одного показателя)
    outcome: 'ohisAfter',
    outcomeAlso: ['ohisBefore'],
    method: { ...T.method, correct: 1 },
    code: {
      templates: {
        R: [
          'd <- read.csv("case42_oral_hygiene.csv")',
          'before <- d$[0]',
          'after <- d$[1]',
          'c(mean(before), mean(after))',
          't.test(before, after, paired = TRUE)',
        ],
        Python: [
          'import pandas as pd',
          'from scipy import stats',
          'd = pd.read_csv("case42_oral_hygiene.csv")',
          'before, after = d["[0]"], d["[1]"]',
          'print(round(before.mean(), 3), round(after.mean(), 3))',
          'res = stats.ttest_rel(before, after)',
          'print(res.statistic, res.pvalue, res.df)',
          'ci = res.confidence_interval()',
          'print(ci.low, ci.high)',
        ],
      },
      blankAnswers: ['ohis_before', 'ohis_after'],
      freeRequired: [{ source: '(t\\.test|ttest_rel)' }, { source: 'ohis_before' }, { source: 'ohis_after' }],
      outputs: OUTPUTS,
      errors: T.errors,
      // ResultChart показывает проценты: доля подростков, у которых индекс снизился (36 из 40)
      chart: { title: T.chartTitle, bars: [[T.bars[0], 90.0], [T.bars[1], 10.0]] },
    },
    interpretation: {
      checklist: [
        { label: T.checklist[0], pattern: PATTERNS.means },
        { label: T.checklist[1], pattern: PATTERNS.difference },
        { label: T.checklist[2], pattern: PATTERNS.test },
        { label: T.checklist[3], pattern: PATTERNS.limitation },
      ],
    },
    aiTrap: { fragments: T.fragments, wrongIndex: 2, explanation: PATTERNS.aiTrap },
    debrief: T.debrief,
    tutor: { quick: T.tutor },
  }
}
