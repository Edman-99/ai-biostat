/**
 * Какие кейсы видит студент (решение автора 01.12.2026). Кейс 1 каждой ОП админ разбирает в практическом
 * руководстве, поэтому студенту он не показывается; из остальных студент проходит ОДИН на выбор — как только он
 * начал один, остальные закрываются. Тестовые группы («…ТЕСТ») видят всё без замков — на них делается руководство.
 * Специалисты и преподаватели — без ограничений.
 */
export interface ChoiceItem { id: string; started: boolean }
export interface ChoiceResult<T> { items: (T & { locked: boolean; chosenId: string | null })[] }

export const isTestGroup = (group: string | null | undefined) => /ТЕСТ$/.test(group ?? '')

export function applyCaseChoice<T extends ChoiceItem>(list: T[], role: string | undefined, group: string | null | undefined, hasProgram: boolean): ChoiceResult<T> {
  const free = role !== 'student' || isTestGroup(group) || !hasProgram
  if (free) return { items: list.map(x => ({ ...x, locked: false, chosenId: null })) }
  if (list.length <= 1) return { items: list.map(x => ({ ...x, locked: false, chosenId: null })) }  // ОП с одним кейсом (Фармация) — он и открыт
  const pool = list.slice(1)                                   // кейс 1 — в руководстве админа
  const chosen = pool.find(x => x.started)?.id ?? null
  return { items: pool.map(x => ({ ...x, locked: chosen !== null && x.id !== chosen, chosenId: chosen })) }
}
