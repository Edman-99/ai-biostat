import type { Lang } from '@/api/types'
import type { CaseDefinition, Pattern } from '@/domain/cases/CaseDefinition'
import { int, rng, shuffledUnits } from '../shared/synthetic'
import { toCsv } from '@/domain/analysis/Dataset'

/**
 * Кейс 11 (ОП «Медицина»). Артериальная гипертензия: новый препарат X против стандартной терапии —
 * рандомизированное исследование, t-критерий Стьюдента для двух независимых групп по изменению САД за 8 недель.
 * Вымышленный кейс (Claude, 26.11.2026) — нужна экспертиза.
 * Генерация: seed 1111; по 60 пациентов в группах new / std (перемешаны); САД до — 145–180;
 * изменение = round(−18 или −12 + 10·N(0,1)); sbp_8w = sbp_baseline + sbp_change.
 * Эталон (scipy, equal_var=True): new −18,8167 (SD 10,92), std −13,2500 (SD 10,59);
 * разность new − std = −5,567 мм рт. ст. (95% ДИ −9,455…−1,679); t = −2,8352, df = 118, p = 0,00539.
 */
const SEX: Record<Lang, { m: string; f: string }> = { ru: { m: 'М', f: 'Ж' }, kk: { m: 'Е', f: 'Ә' }, en: { m: 'M', f: 'F' } }

/** Нормальное число (Бокс–Мюллер) из равномерного генератора. */
const normal = (R: () => number) => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R())

const COLUMNS = ['id', 'age', 'sex', 'group', 'sbp_baseline', 'sbp_8w', 'sbp_change']

export function generateCase11Rows(lang: Lang = 'ru', dirty = true) {
  const R = rng(1111)
  const groups = shuffledUnits<string>(R, [['new', 60], ['std', 60]])
  const rows = groups.map((group, i) => {
    const baseline = int(R, 145, 180)
    const change = Math.round((group === 'new' ? -18 : -12) + 10 * normal(R))
    return {
      id: i + 1,
      age: int(R, 40, 75),
      sex: R() < 0.5 ? SEX[lang].m : SEX[lang].f,
      group,
      sbp_baseline: baseline,
      sbp_8w: baseline + change,
      sbp_change: change,
    }
  })
  if (!dirty) return rows
  // «грязь» для шага 2
  rows[2].sbp_baseline = rows[2].sbp_baseline * 10   // 1490 вместо 149
  rows[6].age = 7                                    // вне критериев включения 40–75
  rows[10].sbp_change = -rows[10].sbp_change         // 10 вместо −10: знак перепутан
  return rows
}

const PATTERNS = {
  means: { source: 'средн|орташа|mean|average', flags: 'i' },
  difference: { source: '(разност|разниц|айырма|difference|доверит|сенім|confidence|95\\s?%)', flags: 'i' },
  test: { source: '(t\\s*=|t\\s*\\(|t-крит|t-test|p\\s*[=<]|df\\s*=|еркіндік|степен)', flags: 'i' },
  clinical: { source: '(клинич|клиникал|clinical|8 недел|8 апта|8 weeks|eight weeks|побочн|жанама|side effect|adverse|одной клиник|бір клиника|single (centre|center|clinic)|огранич|шектеу|limit)', flags: 'i' },
  aiTrap: { source: '(при условии|если нулев|нулевая гипотеза верн|верна нулевая|вероятност\\S* (получить|данных|наблюд)|такие или более|более крайн|не вероятност|шартында|гипотеза дұрыс болса|дұрыс болған жағдайда|ықтималдығы емес|деректердің ықтималдығы|given|assuming|if the null|null hypothesis (is|were) true|probability of (the |observing |such |these )?(data|results)|as extreme|not the probability)', flags: 'i' },
} satisfies Record<string, Pattern>

interface Text {
  title: string
  shortTitle: string
  situation: CaseDefinition['situation']
  dataErrors: Record<number, string>
  retryHint: string
  allFoundNote: string
  variables: Record<'id' | 'age' | 'sex' | 'group' | 'baseline' | 'sbp8w' | 'change', string>
  method: Omit<CaseDefinition['method'], 'correct'>
  errors: CaseDefinition['code']['errors']
  chartTitle: string
  chartUnit: string
  bars: [string, string]
  checklist: [string, string, string, string]
  fragments: string[]
  debrief: CaseDefinition['debrief']
  tutor: CaseDefinition['tutor']['quick']
}

const TEXT: Record<Lang, Text> = {
  ru: {
    title: 'Артериальная гипертензия: новый препарат против стандартной терапии',
    shortTitle: 'Новый антигипертензивный препарат',
    situation: {
      paragraphs: [
        'Вы — врач-терапевт клиники Учебной территории и участвуете в рандомизированном контролируемом исследовании (RCT). Пациентов с артериальной гипертензией 1–2 степени случайным образом распределили в две группы: одна получает новый антигипертензивный «Препарат X», другая — стандартную терапию. Руководитель исследования просит оценить, сильнее ли снижается давление на новом препарате.',
        'В исследовании **120** пациентов (по 60 в группе). Систолическое артериальное давление (САД, SBP) измеряли до начала лечения и через 8 недель; изменение = САД через 8 недель − САД до лечения (отрицательное значение — снижение).',
      ],
      goal: 'Что вы будете уметь после кейса: сравнивать средние в двух независимых группах t-критерием, рассчитывать разность средних с 95% ДИ и правильно объяснять, что означает p-значение.',
    },
    dataErrors: {
      3: 'САД до лечения 1490 мм рт. ст. — лишний ноль (вероятно, 149)',
      7: 'Возраст 7 лет — вне критериев включения (40–75 лет), опечатка',
      11: 'sbp_change = 10, хотя 154 − 164 = −10: перепутан знак изменения',
    },
    retryHint: 'Проверьте диапазоны давления и возраста и пересчитайте изменение САД по двум измерениям.',
    allFoundNote: 'Все три проблемы найдены. В анализе значения исправлены по первичной документации; на итоговое сравнение групп они не влияют.',
    variables: {
      id: 'Номер пациента', age: 'Возраст, лет', sex: 'Пол', group: 'Группа (new — Препарат X, std — стандартная терапия)',
      baseline: 'САД до лечения, мм рт. ст.', sbp8w: 'САД через 8 недель, мм рт. ст.', change: 'Изменение САД за 8 недель, мм рт. ст.',
    },
    method: {
      question: 'Нужно сравнить среднее изменение САД за 8 недель между группой «Препарат X» и группой стандартной терапии (разные пациенты; изменение распределено близко к нормальному). Какой метод подходит?',
      options: ['Парный t-критерий для зависимых измерений', 't-критерий Стьюдента для двух независимых групп (по изменению САД)', 'χ²-критерий для таблицы сопряженности', 'Критерий Манна–Уитни', 'Корреляция Пирсона между возрастом и САД'],
      retryHint: 'Подумайте: это одни и те же пациенты или две разные группы? Что сравнивают — средние или доли? Близко ли распределение к нормальному?',
      failNote: 'Обе попытки использованы. Направление: среднее количественного исхода в двух независимых группах при распределении, близком к нормальному, сравнивают t-критерием Стьюдента для независимых выборок. Парный t-критерий нужен, когда сравнивают два измерения у одних и тех же людей. Метод отмечен в дебрифинге как зона роста.',
    },
    errors: {
      R: 'Error in eval(predvars, data, env): объект не найден — проверьте имя столбца.',
      Python: 'KeyError: столбец не найден в таблице.',
    },
    chartTitle: 'Среднее снижение САД за 8 недель, мм рт. ст.',
    chartUnit: 'мм рт. ст.',
    bars: ['Препарат X', 'Стандартная терапия'],
    checklist: ['Среднее изменение САД в обеих группах', 'Разность средних и ее 95% ДИ', 't-статистика, df и p-значение', 'Клиническая значимость или ограничение исследования'],
    fragments: [
      'За 8 недель САД снизилось в среднем на 18,8 мм рт. ст. в группе «Препарат X» и на 13,3 мм рт. ст. в группе стандартной терапии.',
      'Разность средних −5,6 мм рт. ст. (95% ДИ −9,5…−1,7); t = −2,84; df = 118.',
      'p = 0,005 означает, что вероятность того, что Препарат X не действует (верна нулевая гипотеза), составляет всего 0,5%.',
      'Чтобы судить о пользе для пациентов, нужно учесть и переносимость препарата.',
    ],
    debrief: {
      referenceConclusion: 'Эталонный вывод: за 8 недель САД снизилось в среднем на 18,8 мм рт. ст. (SD 10,9) в группе «Препарат X» и на 13,3 мм рт. ст. (SD 10,6) в группе стандартной терапии. Разность средних −5,6 мм рт. ст. (95% ДИ −9,5…−1,7; t = −2,84; df = 118; p = 0,005): на новом препарате давление снижается сильнее. Клиническая значимость дополнительного снижения примерно на 6 мм рт. ст. требует оценки вместе с побочными эффектами; исследование длилось только 8 недель и проведено в одной клинике.',
      typesRepeat: 'Типы переменных: количественный исход и номинальная группа',
      methodSecondTryRepeat: 't-критерий для двух независимых групп',
      methodFailedRepeat: 'Независимые и парные выборки: какой t-критерий выбрать',
      aiFound: 'Найдена ошибка ИИ: p-значение истолковано как вероятность гипотезы',
      aiMissed: 'Ошибка ИИ не найдена (фрагмент 3: p — это вероятность получить такие или более крайние данные при условии, что нулевая гипотеза верна, а не вероятность того, что препарат не действует)',
      aiRepeat: 'Что означает p-значение',
      disputeSteps: ['Шаг 7. Интерпретация', 'Шаг 8. Проверка ИИ', 'Шаг 5. Выбор метода'],
    },
    tutor: {
      1: ['Что такое рандомизированное контролируемое исследование?', 'Зачем пациентов распределяют в группы случайно?'],
      2: ['Какие значения САД физиологически невозможны?', 'Как проверить, правильно ли рассчитано изменение?'],
      3: ['Группа лечения — это какой тип переменной?', 'Что здесь исход, а что — фактор?'],
      5: ['Чем парный t-критерий отличается от t-критерия для независимых групп?', 'Когда вместо t-критерия нужен критерий Манна–Уитни?'],
      6: ['Что делает функция t.test() в R?', 'Как получить 95% ДИ для разности средних?'],
      9: ['Как правильно объяснить p-значение?'],
      10: ['Как подготовиться к следующему кейсу?'],
    },
  },

  kk: {
    title: 'Артериялық гипертензия: жаңа препарат стандартты терапияға қарсы',
    shortTitle: 'Жаңа гипертензияға қарсы препарат',
    situation: {
      paragraphs: [
        'Сіз — Оқу аумағындағы клиниканың терапевт дәрігерісіз және рандомизацияланған бақыланатын зерттеуге (RCT) қатысасыз. 1–2 дәрежелі артериялық гипертензиясы бар пациенттер кездейсоқ түрде екі топқа бөлінді: бірі жаңа гипертензияға қарсы «X препаратын», екіншісі стандартты терапияны қабылдайды. Зерттеу жетекшісі жаңа препаратта қысым күштірек төмендей ме, соны бағалауды сұрайды.',
        'Зерттеуге **120** пациент қатысты (әр топта 60). Систолалық артериялық қысым (САҚ, SBP) емдеу басталғанға дейін және 8 аптадан кейін өлшенді; өзгеріс = 8 аптадан кейінгі САҚ − емдеуге дейінгі САҚ (теріс мән — төмендеу).',
      ],
      goal: 'Кейстен кейін не істей аласыз: екі тәуелсіз топтағы орташа мәндерді t-критериймен салыстыру, орташа мәндер айырмасын 95% СА-мен есептеу және p-мәнінің не білдіретінін дұрыс түсіндіру.',
    },
    dataErrors: {
      3: 'Емдеуге дейінгі САҚ 1490 мм с.б. — артық нөл (шамасы, 149)',
      7: 'Жасы 7 жыл — енгізу критерийлерінен тыс (40–75 жас), қате басылған',
      11: 'sbp_change = 10, бірақ 154 − 164 = −10: өзгерістің таңбасы шатастырылған',
    },
    retryHint: 'Қысым мен жастың ауқымын тексеріп, САҚ өзгерісін екі өлшем бойынша қайта есептеңіз.',
    allFoundNote: 'Үш мәселенің бәрі табылды. Талдауда мәндер бастапқы құжаттама бойынша түзетілді; олар топтарды салыстырудың қорытындысына әсер етпейді.',
    variables: {
      id: 'Пациент нөмірі', age: 'Жасы, жыл', sex: 'Жынысы', group: 'Топ (new — X препараты, std — стандартты терапия)',
      baseline: 'Емдеуге дейінгі САҚ, мм с.б.', sbp8w: '8 аптадан кейінгі САҚ, мм с.б.', change: '8 аптадағы САҚ өзгерісі, мм с.б.',
    },
    method: {
      question: '«X препараты» тобы мен стандартты терапия тобы арасында 8 аптадағы САҚ-тың орташа өзгерісін салыстыру керек (пациенттер әртүрлі; өзгерістің таралуы қалыптыға жақын). Қай әдіс сәйкес келеді?',
      options: ['Тәуелді өлшемдерге арналған жұптық t-критерий', 'Екі тәуелсіз топқа арналған Стьюдент t-критерийі (САҚ өзгерісі бойынша)', 'Түйіндес кестеге арналған χ²-критерий', 'Манн–Уитни критерийі', 'Жас пен САҚ арасындағы Пирсон корреляциясы'],
      retryHint: 'Ойланыңыз: бұл сол бір пациенттер ме, әлде екі әртүрлі топ па? Не салыстырылады — орташа мәндер ме, үлестер ме? Таралуы қалыптыға жақын ба?',
      failNote: 'Екі әрекет те пайдаланылды. Бағыт: таралуы қалыптыға жақын сандық нәтиженің екі тәуелсіз топтағы орташа мәндері тәуелсіз іріктемелерге арналған Стьюдент t-критерийімен салыстырылады. Жұптық t-критерий сол бір адамдардағы екі өлшемді салыстырғанда қолданылады. Әдіс дебрифингте даму аймағы ретінде белгіленді.',
    },
    errors: {
      R: 'Error in eval(predvars, data, env): нысан табылмады — баған атауын тексеріңіз.',
      Python: 'KeyError: кестеде мұндай баған жоқ.',
    },
    chartTitle: '8 аптадағы САҚ-тың орташа төмендеуі, мм с.б.',
    chartUnit: 'мм с.б.',
    bars: ['X препараты', 'Стандартты терапия'],
    checklist: ['Екі топтағы САҚ-тың орташа өзгерісі', 'Орташа мәндер айырмасы және оның 95% СА', 't-статистика, df және p-мәні', 'Клиникалық маңыздылық немесе зерттеудің шектеуі'],
    fragments: [
      '8 аптада САҚ «X препараты» тобында орта есеппен 18,8 мм с.б.-ға, стандартты терапия тобында 13,3 мм с.б.-ға төмендеді.',
      'Орташа мәндер айырмасы −5,6 мм с.б. (95% СА −9,5…−1,7); t = −2,84; df = 118.',
      'p = 0,005 X препаратының әсер етпеу (нөлдік гипотезаның дұрыс болу) ықтималдығы небәрі 0,5% екенін білдіреді.',
      'Пациенттерге пайдасын бағалау үшін препараттың көтерімділігін де ескеру керек.',
    ],
    debrief: {
      referenceConclusion: 'Эталон қорытынды: 8 аптада САҚ «X препараты» тобында орта есеппен 18,8 мм с.б.-ға (SD 10,9), стандартты терапия тобында 13,3 мм с.б.-ға (SD 10,6) төмендеді. Орташа мәндер айырмасы −5,6 мм с.б. (95% СА −9,5…−1,7; t = −2,84; df = 118; p = 0,005): жаңа препаратта қысым күштірек төмендейді. Шамамен 6 мм с.б. қосымша төмендеудің клиникалық маңыздылығын жанама әсерлермен бірге бағалау керек; зерттеу небәрі 8 апта жүргізілді және бір клиникада өтті.',
      typesRepeat: 'Айнымалылар түрлері: сандық нәтиже және номиналды топ',
      methodSecondTryRepeat: 'Екі тәуелсіз топқа арналған t-критерий',
      methodFailedRepeat: 'Тәуелсіз және жұптық іріктемелер: қай t-критерийді таңдау керек',
      aiFound: 'ЖИ қатесі табылды: p-мәні гипотезаның ықтималдығы ретінде түсіндірілді',
      aiMissed: 'ЖИ қатесі табылмады (3-фрагмент: p — нөлдік гипотеза дұрыс болған жағдайда осындай немесе одан да шеткі деректерді алу ықтималдығы, препараттың әсер етпеу ықтималдығы емес)',
      aiRepeat: 'p-мәні нені білдіреді',
      disputeSteps: ['7-қадам. Интерпретация', '8-қадам. ЖИ-ді тексеру', '5-қадам. Әдісті таңдау'],
    },
    tutor: {
      1: ['Рандомизацияланған бақыланатын зерттеу деген не?', 'Пациенттер топтарға неге кездейсоқ бөлінеді?'],
      2: ['САҚ-тың қандай мәндері физиологиялық тұрғыда мүмкін емес?', 'Өзгерістің дұрыс есептелгенін қалай тексеруге болады?'],
      3: ['Емдеу тобы — айнымалының қай түрі?', 'Мұнда нәтиже (outcome) не, ал фактор не?'],
      5: ['Жұптық t-критерий тәуелсіз топтарға арналған t-критерийден немен ерекшеленеді?', 'Қашан t-критерийдің орнына Манн–Уитни критерийі керек?'],
      6: ['R-дегі t.test() функциясы не істейді?', 'Орташа мәндер айырмасына 95% СА қалай алынады?'],
      9: ['p-мәнін қалай дұрыс түсіндіруге болады?'],
      10: ['Келесі кейске қалай дайындалуға болады?'],
    },
  },

  en: {
    title: 'Arterial hypertension: a new drug versus standard therapy',
    shortTitle: 'New antihypertensive drug',
    situation: {
      paragraphs: [
        'You are a physician at a clinic in the Training Territory taking part in a randomised controlled trial (RCT). Patients with grade 1–2 arterial hypertension were randomly allocated to two groups: one receives the new antihypertensive “Drug X”, the other receives standard therapy. The principal investigator asks you to assess whether blood pressure falls more on the new drug.',
        'The trial includes **120** patients (60 per group). Systolic blood pressure (SBP) was measured before treatment and after 8 weeks; change = SBP at 8 weeks − SBP before treatment (a negative value means a decrease).',
      ],
      goal: 'After this case you will be able to compare means in two independent groups with a t-test, calculate the difference in means with a 95% CI, and explain correctly what a p-value means.',
    },
    dataErrors: {
      3: 'Baseline SBP of 1490 mmHg — an extra zero (probably 149)',
      7: 'Age of 7 years — outside the inclusion criteria (40–75 years), a typo',
      11: 'sbp_change = 10, although 154 − 164 = −10: the sign of the change is reversed',
    },
    retryHint: 'Check the ranges of blood pressure and age, and recalculate the SBP change from the two measurements.',
    allFoundNote: 'All three problems found. The values are corrected from the source records in the analysis; they do not affect the comparison of the groups.',
    variables: {
      id: 'Patient number', age: 'Age, years', sex: 'Sex', group: 'Group (new — Drug X, std — standard therapy)',
      baseline: 'SBP before treatment, mmHg', sbp8w: 'SBP at 8 weeks, mmHg', change: 'Change in SBP over 8 weeks, mmHg',
    },
    method: {
      question: 'You need to compare the mean change in SBP over 8 weeks between the “Drug X” group and the standard therapy group (different patients; the change is approximately normally distributed). Which method fits?',
      options: ['Paired t-test for dependent measurements', 'Student’s t-test for two independent groups (on the SBP change)', 'χ² test for a contingency table', 'Mann–Whitney test', 'Pearson correlation between age and SBP'],
      retryHint: 'Think: are these the same patients or two different groups? What is compared — means or proportions? Is the distribution close to normal?',
      failNote: 'Both attempts used. Direction: the means of a quantitative outcome in two independent groups, with an approximately normal distribution, are compared with Student’s independent-samples t-test. A paired t-test is used when two measurements are taken on the same people. The method is marked as an area for growth in the debriefing.',
    },
    errors: {
      R: 'Error in eval(predvars, data, env): object not found — check the column name.',
      Python: 'KeyError: column not found in the table.',
    },
    chartTitle: 'Mean reduction in SBP over 8 weeks, mmHg',
    chartUnit: 'mmHg',
    bars: ['Drug X', 'Standard therapy'],
    checklist: ['Mean SBP change in both groups', 'Difference in means and its 95% CI', 't statistic, df and p-value', 'Clinical significance or a limitation of the study'],
    fragments: [
      'Over 8 weeks, SBP fell by a mean of 18.8 mmHg in the “Drug X” group and by 13.3 mmHg in the standard therapy group.',
      'Difference in means −5.6 mmHg (95% CI −9.5 to −1.7); t = −2.84; df = 118.',
      'p = 0.005 means that the probability that Drug X does not work (that the null hypothesis is true) is only 0.5%.',
      'To judge the benefit for patients, the tolerability of the drug should also be considered.',
    ],
    debrief: {
      referenceConclusion: 'Reference conclusion: over 8 weeks, SBP fell by a mean of 18.8 mmHg (SD 10.9) in the “Drug X” group and by 13.3 mmHg (SD 10.6) in the standard therapy group. The difference in means is −5.6 mmHg (95% CI −9.5 to −1.7; t = −2.84; df = 118; p = 0.005): blood pressure falls more on the new drug. The clinical significance of an additional reduction of about 6 mmHg should be judged together with side effects; the trial lasted only 8 weeks and was conducted in a single clinic.',
      typesRepeat: 'Variable types: quantitative outcome and nominal group',
      methodSecondTryRepeat: 't-test for two independent groups',
      methodFailedRepeat: 'Independent vs paired samples: which t-test to choose',
      aiFound: 'AI error found: the p-value was interpreted as the probability of the hypothesis',
      aiMissed: 'AI error not found (fragment 3: p is the probability of obtaining data as extreme as or more extreme than these, assuming the null hypothesis is true — not the probability that the drug does not work)',
      aiRepeat: 'What a p-value means',
      disputeSteps: ['Step 7. Interpretation', 'Step 8. AI check', 'Step 5. Choice of method'],
    },
    tutor: {
      1: ['What is a randomised controlled trial?', 'Why are patients allocated to groups at random?'],
      2: ['Which SBP values are physiologically impossible?', 'How can I check whether the change was calculated correctly?'],
      3: ['What type of variable is the treatment group?', 'What is the outcome here, and what is the factor?'],
      5: ['How does a paired t-test differ from an independent-samples t-test?', 'When is the Mann–Whitney test needed instead of a t-test?'],
      6: ['What does the t.test() function do in R?', 'How do I get a 95% CI for a difference in means?'],
      9: ['How do I explain a p-value correctly?'],
      10: ['How do I prepare for the next case?'],
    },
  },
}

// выводы сняты настоящим запуском в браузере (WebR 0.4.2 / Pyodide 0.26.4), 26.11.2026
const OUTPUTS: CaseDefinition['code']['outputs'] = {
  R: "  group sbp_change\n1   new  -18.81667\n2   std  -13.25000\n\n\tTwo Sample t-test\n\ndata:  sbp_change by group\nt = -2.8352, df = 118, p-value = 0.005389\nalternative hypothesis: true difference in means between group new and group std is not equal to 0\n95 percent confidence interval:\n -9.454697 -1.678636\nsample estimates:\nmean in group new mean in group std \n        -18.81667         -13.25000",
  Python: "            mean        std  count\ngroup                             \nnew   -18.816667  10.919570     60\nstd   -13.250000  10.585607     60\nTtestResult(statistic=-2.8352440714324345, pvalue=0.005389336577238063, df=118.0)\nConfidenceInterval(low=-9.454697200561377, high=-1.6786361327719557)",
}

export function buildCase11(lang: Lang): CaseDefinition {
  const T = TEXT[lang]
  return {
    id: '11',
    title: T.title,
    shortTitle: T.shortTitle,
    situation: T.situation,
    data: {
      fileName: 'case11_hypertension.csv',
      totalRows: 120,
      columns: COLUMNS,
      preview: generateCase11Rows(lang).slice(0, 15),
      errors: T.dataErrors,
      retryHint: T.retryHint,
      allFoundNote: T.allFoundNote,
      csv: () => toCsv(COLUMNS, generateCase11Rows(lang, false)),
    },
    variables: [
      { key: 'id', label: T.variables.id, expected: 'id' },
      { key: 'age', label: T.variables.age, expected: 'q' },
      { key: 'sex', label: T.variables.sex, expected: 'n', accepted: ['b'] },
      { key: 'group', label: T.variables.group, expected: 'n', accepted: ['b'] },
      { key: 'baseline', label: T.variables.baseline, expected: 'q' },
      { key: 'sbp8w', label: T.variables.sbp8w, expected: 'q' },
      { key: 'change', label: T.variables.change, expected: 'q' },
    ],
    outcome: 'change',
    outcomeAlso: ['sbp8w'],
    method: { ...T.method, correct: 1 },
    code: {
      templates: {
        R: [
          'd <- read.csv("case11_hypertension.csv")',
          'f <- [0] ~ [1]',
          'aggregate(f, data = d, FUN = mean)',
          't.test(f, data = d, var.equal = TRUE)',
        ],
        Python: [
          'import pandas as pd',
          'from scipy import stats',
          'd = pd.read_csv("case11_hypertension.csv")',
          'g = d.groupby("[1]")["[0]"]',
          'print(g.agg(["mean", "std", "count"]))',
          'res = stats.ttest_ind(g.get_group("new"), g.get_group("std"), equal_var=True)',
          'print(res)',
          'print(res.confidence_interval())',
        ],
      },
      blankAnswers: ['sbp_change', 'group'],
      freeRequired: [
        { source: '(t\\.test|ttest_ind)' }, { source: 'sbp_change' }, { source: 'group' },
      ],
      outputs: OUTPUTS,
      errors: T.errors,
      chart: { title: T.chartTitle, unit: T.chartUnit, bars: [[T.bars[0], 18.8], [T.bars[1], 13.3]] },
    },
    interpretation: {
      checklist: [
        { label: T.checklist[0], pattern: PATTERNS.means },
        { label: T.checklist[1], pattern: PATTERNS.difference },
        { label: T.checklist[2], pattern: PATTERNS.test },
        { label: T.checklist[3], pattern: PATTERNS.clinical },
      ],
    },
    aiTrap: { fragments: T.fragments, wrongIndex: 2, explanation: PATTERNS.aiTrap },
    debrief: T.debrief,
    tutor: { quick: T.tutor },
  }
}
