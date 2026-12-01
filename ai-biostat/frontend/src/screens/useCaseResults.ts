import { useMemo } from 'react'
import { useAppState, useServices } from '@/app/ServicesContext'
import { catalogFor, programOf, type CatalogEntry } from '@/cases/CaseRegistry'
import { applyCaseChoice } from '@/domain/progress/CaseChoice'
import type { Grade } from '@/domain/grading/GradeScale'
import type { CaseProgress } from '@/domain/progress/types'
import type { ScoreSheet } from '@/domain/scoring/CaseScorer'

export type CaseStatus = 'empty' | 'new' | 'progress' | 'done'

export interface CaseResult {
  entry: CatalogEntry
  status: CaseStatus
  progress: CaseProgress | null
  /** баллы — только после дебрифинга (во время кейса скрыты) */
  sheet: ScoreSheet | null
  grade: Grade | null
  /** закрыт: студент уже выбрал другой кейс (решение автора 01.12.2026 — один кейс на выбор) */
  locked: boolean
  /** какой кейс студент выбрал (null — ещё не выбирал или выбор не нужен) */
  chosenId: string | null
}

/** Кейсы, доступные роли и ОП студента, с состоянием прохождения. Балл появляется с шага 9 (дебрифинг). */
export function useCaseResults(): CaseResult[] {
  const { app, cases, scorer, grades } = useServices()
  const { me, cases: progressById } = useAppState()
  const level = app.level()
  return useMemo(() => {
   const list = catalogFor(me?.role, me?.group).map((entry): Omit<CaseResult, 'locked' | 'chosenId'> => {
    const def = cases.get(entry.id)
    const p = progressById[entry.id] ?? null
    if (!def) return { entry, status: 'empty' as const, progress: null, sheet: null, grade: null }
    if (!p || p.maxStep <= 1 && p.step <= 1) return { entry, status: 'new' as const, progress: p, sheet: null, grade: null }
    if (p.maxStep < 9) return { entry, status: 'progress' as const, progress: p, sheet: null, grade: null }
    const sheet = scorer.score(def, p, level)
    return { entry, status: 'done' as const, progress: p, sheet, grade: grades.gradeOf(sheet.total) }
   })
   // студент: кейс 1 ОП скрыт (руководство админа), из остальных — один на выбор (domain/progress/CaseChoice)
   const withIds = list.map(r => ({ ...r, id: r.entry.id, started: r.status === 'progress' || r.status === 'done' }))
   return applyCaseChoice(withIds, me?.role, me?.group, !!programOf(me?.group)).items
  }, [me?.role, me?.group, cases, progressById, scorer, grades, level])
}
