import type { CaseDefinition } from '@/domain/cases/CaseDefinition'
import type { CodeLang } from '@/domain/progress/types'

/**
 * Что репетитор знает о кейсе (решение автора 26.11.2026: студенты не программисты, репетитор не должен просить
 * «загрузите файл» — всё о кейсе уже у него). Передаём: ситуацию, данные (файл, строки, столбцы с подписями), код R и
 * Python с пропусками и правильными ответами, готовый код и эталонный результат. Ответов на оцениваемые задания
 * (ошибки в данных, типы переменных, метод, вывод) здесь нет — их репетитор не выдаёт (правило 2 в app/tutor.py).
 */
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s)
const plain = (s: string) => s.replace(/\*\*/g, '')

/** Подписи столбцов: переменные шага 3 идут в том же порядке, что и столбцы. */
export function columnLabels(def: CaseDefinition): string {
  return def.data.columns.map((c, i) => {
    const v = def.variables.find(x => x.key === c) ?? (def.variables.length === def.data.columns.length ? def.variables[i] : undefined)
    return v ? `${c} (${v.label})` : c
  }).join('; ')
}

/** Шаблон с подставленными правильными ответами = готовый код. */
const filled = (def: CaseDefinition, lang: CodeLang) =>
  def.code.templates[lang].join('\n').replace(/\[(\d)\]/g, (_, i: string) => def.code.blankAnswers[Number(i)] ?? '')

export function caseTutorContext(def: CaseDefinition, o: { caseLabel: string; codeLang?: CodeLang; step?: number; stepName?: string }): string {
  const lang = o.codeLang ?? 'R'
  const parts = [
    `${o.caseLabel} «${def.title}»${o.step ? `, шаг ${o.step}${o.stepName ? ` «${o.stepName}»` : ''}` : ''}.`,
    `Ситуация: ${clip(plain(def.situation.paragraphs.join(' ')), 700)}`,
    `Данные кейса уже подключены (студенту ничего загружать не нужно): файл ${def.data.fileName}, ${def.data.totalRows} строк. Столбцы: ${columnLabels(def)}.`,
    `Код шага 6 — шаблон с пропусками [0], [1] (студент выбирает в них названия столбцов). Студент сейчас работает на ${lang}.`,
    `Шаблон R:\n${def.code.templates.R.join('\n')}`,
    `Шаблон Python:\n${def.code.templates.Python.join('\n')}`,
    `Правильные ответы для пропусков: ${def.code.blankAnswers.map((a, i) => `[${i}] = ${a}`).join(', ')}.`,
    `Готовый код ${lang}:\n${filled(def, lang)}`,
    `Эталонный результат (${lang}):\n${clip(def.code.outputs[lang] ?? '', 900)}`,
  ]
  return parts.join('\n')
}
