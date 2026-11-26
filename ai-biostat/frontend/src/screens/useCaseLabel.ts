import { useTranslation } from 'react-i18next'
import { useAppState } from '@/app/ServicesContext'
import { caseNo, folderOf } from '@/cases/CaseRegistry'

/**
 * Подпись кейса для экрана. Студент видит только кейсы своей ОП — ему достаточно «Кейс 2».
 * Специалисту и преподавателю (видят кейсы разных ОП) — «Кейс 2 · Стоматология», если не сказано short.
 */
export function useCaseLabel() {
  const { t } = useTranslation()
  const role = useAppState().me?.role
  const no = (id: string) => caseNo(id)
  /** «2» для студента, «2 · Стоматология» для остальных — для строк вида «кейс {{id}}» */
  const ref = (id: string, short = false) => {
    const folder = folderOf(id)
    return short || role === 'student' || !folder ? String(caseNo(id)) : `${caseNo(id)} · ${t(`teacher.allCases.short.${folder}`)}`
  }
  const label = (id: string, short = false) => t('tutor.case', { id: ref(id, short) })
  return { no, ref, label }
}
