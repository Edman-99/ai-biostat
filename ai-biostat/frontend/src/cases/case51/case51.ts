import type { Lang } from '@/api/types'
import type { CaseDefinition, Pattern } from '@/domain/cases/CaseDefinition'
import { rng, shuffledUnits } from '../shared/synthetic'
import { toCsv } from '@/domain/analysis/Dataset'

/**
 * Кейс 51 (ОП «Фармация», решение автора 14.12.2026). Тест «Растворение» таблеток парацетамола 500 мг трёх
 * производителей (A, B, C) — однофакторный дисперсионный анализ (ANOVA) + апостериорный тест Тьюки.
 * Вымышленный кейс (Claude) — нужна экспертиза и вычитка KZ.
 * Генерация: seed 5107; по 30 таблеток каждого производителя (перемешаны); растворение за 30 мин, % =
 * round(86 / 81 / 87 + 4·N(0,1), 1); масса 500 ± 8 мг; твёрдость 70–110 Н.
 * Эталон: A 86,35 (SD 4,68), B 81,09 (3,53), C 87,22 (4,30); F(2, 87) = 18,72, p = 1,74e-07; Тьюки: B−A −5,26 (p < 0,001),
 * C−A 0,86 (p = 0,706), C−B 6,13 (p < 0,001); у B 11 из 30 таблеток ниже 80%.
 */
const normal = (R: () => number) => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R())

const COLUMNS = ['id', 'manufacturer', 'tablet_mass', 'hardness', 'dissolution']
const MEAN: Record<string, number> = { A: 86, B: 81, C: 87 }

export function generateCase51Rows(_lang: Lang = 'ru', dirty = true) {
  const R = rng(5107)
  const groups = shuffledUnits<string>(R, [['A', 30], ['B', 30], ['C', 30]])
  const rows: { id: number; manufacturer: string; tablet_mass: number; hardness: number; dissolution: number }[] = groups.map((m, i) => ({
    id: i + 1,
    manufacturer: m,
    tablet_mass: Math.round((500 + 4 * normal(R)) * 10) / 10,
    hardness: Math.round(70 + 40 * R()),
    dissolution: Math.round((MEAN[m] + 4 * normal(R)) * 10) / 10,
  }))
  if (!dirty) return rows
  const out = rows.map(r => ({ ...r })) as { id: number; manufacturer: string; tablet_mass: number; hardness: number; dissolution: number }[]
  // «грязь» для шага 2
  out[3].dissolution = Math.round(out[3].dissolution * 10)          // 851 вместо 85,1: потеряна запятая
  out[8].tablet_mass = Math.round(out[8].tablet_mass) / 10           // 50,2 мг вместо ~502 мг
  out[12].manufacturer = out[12].manufacturer.toLowerCase()          // «b» вместо «B»: лишняя категория
  return out
}

const PATTERNS = {
  means: { source: 'средн|орташа|mean|average', flags: 'i' },
  anova: { source: '(F\\s*=|F\\s*\\(|ANOVA|дисперсион|дисперсиялық|p\\s*[=<])', flags: 'i' },
  posthoc: { source: '(Тьюки|Tukey|попарн|жұптық|pairwise|апостериор|post[- ]?hoc)', flags: 'i' },
  quality: { source: '(спецификац|80\\s?%|фармакопе|требован|талап|specification|requirement|ограничен|шектеу|limit|in vitro|парти)', flags: 'i' },
  aiTrap: { source: '(хотя бы од|по крайней мере од|не все|не каждый|не различаются|не отличаются|A и C|A–C|A-C|кемінде бір|бәрі емес|барлығы емес|айырмашылығы жоқ|ерекшеленбейді|at least one|not all|not every|do not differ|does not differ|no (significant )?difference between A and C|A and C)', flags: 'i' },
} satisfies Record<string, Pattern>

interface Text {
  title: string
  shortTitle: string
  situation: CaseDefinition['situation']
  dataErrors: Record<number, string>
  retryHint: string
  allFoundNote: string
  variables: Record<'id' | 'manufacturer' | 'mass' | 'hardness' | 'dissolution', string>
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
    title: 'Растворение таблеток парацетамола трёх производителей',
    shortTitle: 'Растворение таблеток',
    situation: {
      paragraphs: [
        'Вы — провизор-аналитик контрольно-аналитической лаборатории Учебной территории. В аптечную сеть поступают таблетки парацетамола 500 мг трёх производителей (A, B и C). Заведующий лабораторией просит проверить, одинаково ли быстро высвобождается действующее вещество у разных производителей, — от этого зависит скорость наступления обезболивающего эффекта.',
        'Проведён тест «Растворение» (in vitro): по **30** таблеток каждого производителя, всего **90**. Для каждой таблетки определены масса (мг), твёрдость (Н) и доля растворившегося парацетамола через 30 минут (%). Требование спецификации учебной лаборатории — не менее 80% за 30 минут.',
      ],
      goal: 'Что вы будете уметь после кейса: сравнивать средние в трёх и более группах однофакторным дисперсионным анализом (ANOVA), понимать, зачем нужен апостериорный тест Тьюки, и правильно читать его результаты.',
    },
    dataErrors: {
      4: 'Растворение 851% — невозможно (больше 100%): потеряна запятая, вероятно 85,1%',
      9: 'Масса таблетки 50,2 мг — для таблетки 500 мг невозможно: сдвиг запятой, вероятно 502 мг',
      13: 'Производитель «b» строчной буквой — программа посчитает его четвёртой группой; должно быть «B»',
    },
    retryHint: 'Проверьте допустимые диапазоны процента растворения и массы таблетки, а также одинаково ли записаны названия производителей.',
    allFoundNote: 'Все три проблемы найдены. В анализе значения исправлены по журналу испытаний; на итоговое сравнение производителей они не влияют.',
    variables: {
      id: 'Номер таблетки', manufacturer: 'Производитель (A, B, C)', mass: 'Масса таблетки, мг', hardness: 'Твёрдость таблетки, Н',
      dissolution: 'Растворилось за 30 минут, %',
    },
    method: {
      question: 'Нужно сравнить средний процент растворения за 30 минут у таблеток трёх производителей (разные таблетки; распределение близко к нормальному) и выяснить, какие именно производители различаются. Какой метод подходит?',
      options: [
        'Три t-критерия попарно (A–B, A–C, B–C) без поправки на множественные сравнения',
        'Однофакторный дисперсионный анализ (ANOVA), затем апостериорный тест Тьюки',
        'χ²-критерий для таблицы сопряжённости',
        'Парный t-критерий',
        'Корреляция Пирсона между массой таблетки и растворением',
      ],
      retryHint: 'Подумайте: сколько групп сравнивается? Что происходит с вероятностью ложной находки, если сделать много попарных сравнений? Исход количественный или качественный?',
      failNote: 'Обе попытки использованы. Направление: средние количественного исхода в трёх и более независимых группах сравнивают однофакторным дисперсионным анализом (ANOVA). Если ANOVA показывает различие, апостериорный тест (Тьюки) определяет, какие именно группы различаются, с поправкой на множественные сравнения. Несколько t-критериев без поправки завышают риск ложной находки. Метод отмечен в дебрифинге как зона роста.',
    },
    errors: {
      R: 'Error in eval(predvars, data, env): объект не найден — проверьте имя столбца.',
      Python: 'KeyError: столбец не найден в таблице.',
    },
    chartTitle: 'Средний процент растворения за 30 минут, %',
    bars: ['Производитель A', 'Производитель B', 'Производитель C'],
    checklist: ['Средний процент растворения у каждого производителя', 'Результат ANOVA: F и p-значение', 'Попарные сравнения (тест Тьюки): какие производители различаются', 'Соответствие требованию 80% или ограничение испытания'],
    fragments: [
      'Через 30 минут растворилось в среднем {A}% у производителя A, {B}% у B и {C}% у C.',
      'Дисперсионный анализ: F = {F}, p < 0,001 — средние различаются.',
      'Значит, все три производителя статистически значимо отличаются друг от друга: A от B, A от C и B от C.',
      'Перед выводом о взаимозаменяемости препаратов нужно учесть и другие показатели качества.',
    ],
    debrief: {
      referenceConclusion: 'Эталонный вывод: через 30 минут растворилось в среднем {A}% (SD {sA}) у производителя A, {B}% (SD {sB}) у B и {C}% (SD {sC}) у C. Однофакторный дисперсионный анализ (ANOVA): F = {F}, p < 0,001 — хотя бы один производитель отличается. Тест Тьюки: B ниже, чем A (разность {dAB} п. п., p < 0,001) и чем C ({dCB} п. п., p < 0,001); A и C статистически значимо не различаются (p = {pAC}). Все средние выше требования спецификации 80%, но у производителя B часть таблеток ниже 80% — это стоит проверить. Ограничение: испытание in vitro, одна партия каждого производителя.',
      typesRepeat: 'Типы переменных: количественный исход и номинальный фактор с тремя группами',
      methodSecondTryRepeat: 'ANOVA и апостериорный тест для трёх и более групп',
      methodFailedRepeat: 'Почему нельзя делать много t-критериев: проблема множественных сравнений',
      aiFound: 'Найдена ошибка ИИ: значимый ANOVA истолкован как различие всех групп между собой',
      aiMissed: 'Ошибка ИИ не найдена (фрагмент 3: значимый F-критерий означает лишь, что хотя бы одна группа отличается; по тесту Тьюки A и C не различаются)',
      aiRepeat: 'Что показывает ANOVA и что — апостериорный тест',
      disputeSteps: ['Шаг 7. Интерпретация', 'Шаг 8. Проверка ИИ', 'Шаг 5. Выбор метода'],
    },
    tutor: {
      1: ['Что такое тест «Растворение» и зачем он нужен?', 'Почему скорость растворения важна для эффекта препарата?'],
      2: ['Может ли процент растворения быть больше 100?', 'Почему разное написание названия группы — это ошибка данных?'],
      3: ['Производитель — это какой тип переменной?', 'Что здесь исход, а что — фактор?'],
      5: ['Почему для трёх групп не делают три t-критерия?', 'Что такое множественные сравнения?'],
      6: ['Что делают функции aov() и TukeyHSD() в R?', 'Как читать таблицу дисперсионного анализа?'],
      9: ['Чем ANOVA отличается от апостериорного теста?'],
      10: ['Как подготовиться к следующему кейсу?'],
    },
  },

  kk: {
    title: 'Үш өндірушінің парацетамол таблеткаларының ерігіштігі',
    shortTitle: 'Таблеткалардың ерігіштігі',
    situation: {
      paragraphs: [
        'Сіз — Оқу аумағындағы бақылау-талдау зертханасының провизор-талдаушысысыз. Дәріхана желісіне үш өндірушінің (A, B және C) парацетамол 500 мг таблеткалары түседі. Зертхана меңгерушісі әсер етуші заттың әртүрлі өндірушілерде бірдей жылдамдықпен босап шыға ма, соны тексеруді сұрайды — ауырсынуды басатын әсердің қаншалықты тез басталатыны осыған байланысты.',
        '«Ерігіштік» сынағы (in vitro) жүргізілді: әр өндірушіден **30** таблеткадан, барлығы **90**. Әр таблетка үшін массасы (мг), қаттылығы (Н) және 30 минуттан кейін еріген парацетамол үлесі (%) анықталды. Оқу зертханасы спецификациясының талабы — 30 минутта кемінде 80%.',
      ],
      goal: 'Кейстен кейін не істей аласыз: үш және одан көп топтағы орташа мәндерді бірфакторлы дисперсиялық талдаумен (ANOVA) салыстыру, Тьюки апостериорлық тестінің не үшін қажет екенін түсіну және оның нәтижелерін дұрыс оқу.',
    },
    dataErrors: {
      4: 'Ерігіштік 851% — мүмкін емес (100%-дан көп): үтір түсіп қалған, шамасы 85,1%',
      9: 'Таблетка массасы 50,2 мг — 500 мг таблетка үшін мүмкін емес: үтір жылжыған, шамасы 502 мг',
      13: 'Өндіруші кіші әріппен «b» — бағдарлама оны төртінші топ деп санайды; «B» болуы керек',
    },
    retryHint: 'Ерігіштік пайызы мен таблетка массасының рұқсат етілген ауқымын, сондай-ақ өндірушілер атауының бірдей жазылғанын тексеріңіз.',
    allFoundNote: 'Үш мәселенің бәрі табылды. Талдауда мәндер сынақ журналы бойынша түзетілді; олар өндірушілерді салыстырудың қорытындысына әсер етпейді.',
    variables: {
      id: 'Таблетка нөмірі', manufacturer: 'Өндіруші (A, B, C)', mass: 'Таблетка массасы, мг', hardness: 'Таблетка қаттылығы, Н',
      dissolution: '30 минутта еріді, %',
    },
    method: {
      question: 'Үш өндірушінің таблеткаларында 30 минуттағы орташа ерігіштік пайызын салыстырып (таблеткалар әртүрлі; таралуы қалыптыға жақын), нақты қай өндірушілердің ерекшеленетінін анықтау керек. Қай әдіс сәйкес келеді?',
      options: [
        'Көптік салыстыруларға түзетусіз жұппен үш t-критерий (A–B, A–C, B–C)',
        'Бірфакторлы дисперсиялық талдау (ANOVA), содан кейін Тьюки апостериорлық тесті',
        'Түйіндес кестеге арналған χ²-критерий',
        'Жұптық t-критерий',
        'Таблетка массасы мен ерігіштік арасындағы Пирсон корреляциясы',
      ],
      retryHint: 'Ойланыңыз: қанша топ салыстырылады? Жұптық салыстырулар көп болса, жалған табылу ықтималдығы не болады? Нәтиже сандық па, сапалық па?',
      failNote: 'Екі әрекет те пайдаланылды. Бағыт: үш және одан көп тәуелсіз топтағы сандық нәтиженің орташа мәндері бірфакторлы дисперсиялық талдаумен (ANOVA) салыстырылады. ANOVA айырмашылықты көрсетсе, апостериорлық тест (Тьюки) көптік салыстыруларға түзетумен нақты қай топтардың ерекшеленетінін анықтайды. Түзетусіз бірнеше t-критерий жалған табылу қаупін арттырады. Әдіс дебрифингте даму аймағы ретінде белгіленді.',
    },
    errors: {
      R: 'Error in eval(predvars, data, env): нысан табылмады — баған атауын тексеріңіз.',
      Python: 'KeyError: кестеде мұндай баған жоқ.',
    },
    chartTitle: '30 минуттағы орташа ерігіштік пайызы, %',
    bars: ['A өндірушісі', 'B өндірушісі', 'C өндірушісі'],
    checklist: ['Әр өндірушінің орташа ерігіштік пайызы', 'ANOVA нәтижесі: F және p-мәні', 'Жұптық салыстырулар (Тьюки тесті): қай өндірушілер ерекшеленеді', '80% талабына сәйкестік немесе сынақтың шектеуі'],
    fragments: [
      '30 минуттан кейін A өндірушісінде орта есеппен {A}%, B-да {B}%, C-да {C}% еріді.',
      'Дисперсиялық талдау: F = {F}, p < 0,001 — орташа мәндер ерекшеленеді.',
      'Демек, үш өндірушінің бәрі бір-бірінен статистикалық маңызды ерекшеленеді: A B-дан, A C-дан және B C-дан.',
      'Препараттардың өзара алмастырылатыны туралы қорытынды алдында сапаның басқа көрсеткіштерін де ескеру керек.',
    ],
    debrief: {
      referenceConclusion: 'Эталон қорытынды: 30 минуттан кейін A өндірушісінде орта есеппен {A}% (SD {sA}), B-да {B}% (SD {sB}), C-да {C}% (SD {sC}) еріді. Бірфакторлы дисперсиялық талдау (ANOVA): F = {F}, p < 0,001 — кемінде бір өндіруші ерекшеленеді. Тьюки тесті: B A-дан ({dAB} п. т., p < 0,001) және C-дан ({dCB} п. т., p < 0,001) төмен; A мен C статистикалық маңызды ерекшеленбейді (p = {pAC}). Барлық орташа мәндер спецификацияның 80% талабынан жоғары, бірақ B өндірушісінде таблеткалардың бір бөлігі 80%-дан төмен — мұны тексерген жөн. Шектеу: сынақ in vitro, әр өндірушіден бір партия.',
      typesRepeat: 'Айнымалылар түрлері: сандық нәтиже және үш топты номиналды фактор',
      methodSecondTryRepeat: 'Үш және одан көп топқа арналған ANOVA және апостериорлық тест',
      methodFailedRepeat: 'Неге көп t-критерий жасауға болмайды: көптік салыстырулар мәселесі',
      aiFound: 'ЖИ қатесі табылды: маңызды ANOVA барлық топтардың бір-бірінен ерекшеленуі ретінде түсіндірілді',
      aiMissed: 'ЖИ қатесі табылмады (3-фрагмент: маңызды F-критерий тек кемінде бір топтың ерекшеленетінін білдіреді; Тьюки тесті бойынша A мен C ерекшеленбейді)',
      aiRepeat: 'ANOVA нені көрсетеді, ал апостериорлық тест нені көрсетеді',
      disputeSteps: ['7-қадам. Интерпретация', '8-қадам. ЖИ-ді тексеру', '5-қадам. Әдісті таңдау'],
    },
    tutor: {
      1: ['«Ерігіштік» сынағы деген не және ол не үшін қажет?', 'Ерігіштік жылдамдығы препараттың әсері үшін неге маңызды?'],
      2: ['Ерігіштік пайызы 100-ден көп бола ала ма?', 'Топ атауының әртүрлі жазылуы неге деректер қатесі болып табылады?'],
      3: ['Өндіруші — айнымалының қай түрі?', 'Мұнда нәтиже (outcome) не, ал фактор не?'],
      5: ['Неге үш топ үшін үш t-критерий жасамайды?', 'Көптік салыстырулар деген не?'],
      6: ['R-дегі aov() және TukeyHSD() функциялары не істейді?', 'Дисперсиялық талдау кестесін қалай оқиды?'],
      9: ['ANOVA апостериорлық тесттен немен ерекшеленеді?'],
      10: ['Келесі кейске қалай дайындалуға болады?'],
    },
  },

  en: {
    title: 'Dissolution of paracetamol tablets from three manufacturers',
    shortTitle: 'Tablet dissolution',
    situation: {
      paragraphs: [
        'You are an analytical pharmacist at the quality control laboratory of the Training Territory. A pharmacy chain receives paracetamol 500 mg tablets from three manufacturers (A, B and C). The head of the laboratory asks you to check whether the active substance is released equally fast from the different manufacturers’ tablets — this determines how quickly pain relief begins.',
        'A dissolution test (in vitro) was carried out on **30** tablets from each manufacturer, **90** in total. For each tablet, the mass (mg), hardness (N) and the percentage of paracetamol dissolved after 30 minutes were measured. The training laboratory’s specification requires at least 80% in 30 minutes.',
      ],
      goal: 'After this case you will be able to compare means in three or more groups with one-way analysis of variance (ANOVA), understand why a post hoc Tukey test is needed, and read its results correctly.',
    },
    dataErrors: {
      4: 'Dissolution of 851% — impossible (more than 100%): the decimal point was lost, probably 85.1%',
      9: 'Tablet mass of 50.2 mg — impossible for a 500 mg tablet: the decimal point is shifted, probably 502 mg',
      13: 'Manufacturer “b” in lower case — the software will treat it as a fourth group; it should be “B”',
    },
    retryHint: 'Check the plausible ranges of the dissolution percentage and tablet mass, and whether the manufacturer names are written consistently.',
    allFoundNote: 'All three problems found. The values are corrected from the test log in the analysis; they do not affect the comparison of manufacturers.',
    variables: {
      id: 'Tablet number', manufacturer: 'Manufacturer (A, B, C)', mass: 'Tablet mass, mg', hardness: 'Tablet hardness, N',
      dissolution: 'Dissolved in 30 minutes, %',
    },
    method: {
      question: 'You need to compare the mean percentage dissolved in 30 minutes for tablets from three manufacturers (different tablets; approximately normal distribution) and find out which manufacturers differ. Which method fits?',
      options: [
        'Three pairwise t-tests (A–B, A–C, B–C) without correction for multiple comparisons',
        'One-way analysis of variance (ANOVA), followed by a post hoc Tukey test',
        'χ² test for a contingency table',
        'Paired t-test',
        'Pearson correlation between tablet mass and dissolution',
      ],
      retryHint: 'Think: how many groups are compared? What happens to the chance of a false finding if you make many pairwise comparisons? Is the outcome quantitative or categorical?',
      failNote: 'Both attempts used. Direction: the means of a quantitative outcome in three or more independent groups are compared with one-way analysis of variance (ANOVA). If ANOVA shows a difference, a post hoc test (Tukey) identifies which groups differ, with correction for multiple comparisons. Several uncorrected t-tests inflate the risk of a false finding. The method is marked as an area for growth in the debriefing.',
    },
    errors: {
      R: 'Error in eval(predvars, data, env): object not found — check the column name.',
      Python: 'KeyError: column not found in the table.',
    },
    chartTitle: 'Mean percentage dissolved in 30 minutes, %',
    bars: ['Manufacturer A', 'Manufacturer B', 'Manufacturer C'],
    checklist: ['Mean percentage dissolved for each manufacturer', 'ANOVA result: F and p-value', 'Pairwise comparisons (Tukey test): which manufacturers differ', 'Compliance with the 80% requirement or a limitation of the test'],
    fragments: [
      'After 30 minutes, a mean of {A}% had dissolved for manufacturer A, {B}% for B and {C}% for C.',
      'Analysis of variance: F = {F}, p < 0.001 — the means differ.',
      'Therefore, all three manufacturers differ significantly from one another: A from B, A from C and B from C.',
      'Before concluding that the products are interchangeable, other quality indicators should also be considered.',
    ],
    debrief: {
      referenceConclusion: 'Reference conclusion: after 30 minutes, a mean of {A}% (SD {sA}) had dissolved for manufacturer A, {B}% (SD {sB}) for B and {C}% (SD {sC}) for C. One-way analysis of variance (ANOVA): F = {F}, p < 0.001 — at least one manufacturer differs. Tukey test: B is lower than A (difference {dAB} percentage points, p < 0.001) and than C ({dCB} percentage points, p < 0.001); A and C do not differ significantly (p = {pAC}). All means are above the 80% specification, but some of manufacturer B’s tablets fall below 80% — this is worth checking. Limitation: an in vitro test, one batch per manufacturer.',
      typesRepeat: 'Variable types: quantitative outcome and a nominal factor with three groups',
      methodSecondTryRepeat: 'ANOVA and a post hoc test for three or more groups',
      methodFailedRepeat: 'Why not run many t-tests: the multiple comparisons problem',
      aiFound: 'AI error found: a significant ANOVA was interpreted as all groups differing from one another',
      aiMissed: 'AI error not found (fragment 3: a significant F test only means that at least one group differs; by the Tukey test, A and C do not differ)',
      aiRepeat: 'What ANOVA shows and what a post hoc test shows',
      disputeSteps: ['Step 7. Interpretation', 'Step 8. AI check', 'Step 5. Choice of method'],
    },
    tutor: {
      1: ['What is a dissolution test and why is it needed?', 'Why does the dissolution rate matter for a drug’s effect?'],
      2: ['Can the percentage dissolved be over 100?', 'Why is inconsistent spelling of a group name a data error?'],
      3: ['What type of variable is the manufacturer?', 'What is the outcome here, and what is the factor?'],
      5: ['Why not run three t-tests for three groups?', 'What are multiple comparisons?'],
      6: ['What do the aov() and TukeyHSD() functions do in R?', 'How do I read an analysis of variance table?'],
      9: ['How does ANOVA differ from a post hoc test?'],
      10: ['How do I prepare for the next case?'],
    },
  },
}

/** Числа эталона (подставляются в тексты; RU/KZ — с запятой). Сняты настоящим запуском R/Python. */
const NUM = { A: '86.4', B: '81.1', C: '87.2', sA: '4.7', sB: '3.5', sC: '4.3', F: '18.7', dAB: '5.3', dCB: '6.1', pAC: '0.71' }
const fill = (s: string, lang: Lang) =>
  s.replace(/\{(\w+)\}/g, (_, k: keyof typeof NUM) => (lang === 'en' ? NUM[k] : NUM[k].replace('.', ',')))

// R — настоящий запуск в WebR 0.4.2; Python — scipy (вывод совпадает на ru/kk/en), 14.12.2026
const OUTPUTS: CaseDefinition['code']['outputs'] = {
  R: "  manufacturer dissolution\n1            A    86.35333\n2            B    81.09000\n3            C    87.21667\n             Df Sum Sq Mean Sq F value   Pr(>F)    \nmanufacturer  2  659.8   329.9   18.72 1.74e-07 ***\nResiduals    87 1533.6    17.6                     \n---\nSignif. codes:  0 ‘***’ 0.001 ‘**’ 0.01 ‘*’ 0.05 ‘.’ 0.1 ‘ ’ 1\n  Tukey multiple comparisons of means\n    95% family-wise confidence level\n\nFit: aov(formula = f, data = d)\n\n$manufacturer\n          diff       lwr       upr     p adj\nB-A -5.2633333 -7.848240 -2.678427 0.0000156\nC-A  0.8633333 -1.721573  3.448240 0.7062333\nC-B  6.1266667  3.541760  8.711573 0.0000006",
  Python: "                   mean       std  count\nmanufacturer                            \nA             86.353333  4.682597     30\nB             81.090000  3.525410     30\nC             87.216667  4.304375     30\nF_onewayResult(statistic=18.716097165499114, pvalue=1.7358509628504247e-07)\nPairwise Group Comparisons (95.0% Confidence Interval)\nComparison  Statistic  p-value  Lower CI  Upper CI\n (0 - 1)      5.263     0.000     2.678     7.848\n (0 - 2)     -0.863     0.706    -3.448     1.722\n (1 - 0)     -5.263     0.000    -7.848    -2.678\n (1 - 2)     -6.127     0.000    -8.712    -3.542\n (2 - 0)      0.863     0.706    -1.722     3.448\n (2 - 1)      6.127     0.000     3.542     8.712",
}

export function buildCase51(lang: Lang): CaseDefinition {
  const T = TEXT[lang]
  const f = (s: string) => fill(s, lang)
  return {
    id: '51',
    title: T.title,
    shortTitle: T.shortTitle,
    situation: T.situation,
    data: {
      fileName: 'case51_dissolution.csv',
      totalRows: 90,
      columns: COLUMNS,
      preview: generateCase51Rows(lang).slice(0, 15),
      errors: T.dataErrors,
      retryHint: T.retryHint,
      allFoundNote: T.allFoundNote,
      csv: () => toCsv(COLUMNS, generateCase51Rows(lang, false)),
    },
    variables: [
      { key: 'id', label: T.variables.id, expected: 'id' },
      { key: 'manufacturer', label: T.variables.manufacturer, expected: 'n' },
      { key: 'mass', label: T.variables.mass, expected: 'q' },
      { key: 'hardness', label: T.variables.hardness, expected: 'q' },
      { key: 'dissolution', label: T.variables.dissolution, expected: 'q' },
    ],
    outcome: 'dissolution',
    method: { ...T.method, correct: 1 },
    code: {
      templates: {
        R: [
          'd <- read.csv("case51_dissolution.csv")',
          'f <- [0] ~ [1]',
          'aggregate(f, data = d, FUN = mean)',
          'fit <- aov(f, data = d)',
          'summary(fit)',
          'TukeyHSD(fit)',
        ],
        Python: [
          'import pandas as pd',
          'from scipy import stats',
          'd = pd.read_csv("case51_dissolution.csv")',
          'g = d.groupby("[1]")["[0]"]',
          'print(g.agg(["mean", "std", "count"]))',
          'groups = [x for _, x in g]',
          'print(stats.f_oneway(*groups))',
          'print(stats.tukey_hsd(*groups))',
        ],
      },
      blankAnswers: ['dissolution', 'manufacturer'],
      freeRequired: [
        { source: '(aov|f_oneway|anova)' }, { source: 'dissolution' }, { source: 'manufacturer' },
      ],
      outputs: OUTPUTS,
      errors: T.errors,
      chart: { title: T.chartTitle, bars: [[T.bars[0], Number(NUM.A)], [T.bars[1], Number(NUM.B)], [T.bars[2], Number(NUM.C)]] },
    },
    interpretation: {
      checklist: [
        { label: T.checklist[0], pattern: PATTERNS.means },
        { label: T.checklist[1], pattern: PATTERNS.anova },
        { label: T.checklist[2], pattern: PATTERNS.posthoc },
        { label: T.checklist[3], pattern: PATTERNS.quality },
      ],
    },
    aiTrap: { fragments: T.fragments.map(f), wrongIndex: 2, explanation: PATTERNS.aiTrap },
    debrief: { ...T.debrief, referenceConclusion: f(T.debrief.referenceConclusion) },
    tutor: { quick: T.tutor },
  }
}
