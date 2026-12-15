/** Формы данных, которыми обмениваются фронтенд и сервер (app/main.py). */
import type { CaseProgress } from '@/domain/progress/types'
import type { AiCheckAnswer } from '@/domain/aicheck/AiCheckTrainer'

export type ServerRole = 'student' | 'specialist' | 'teacher'
export type Lang = 'ru' | 'kk' | 'en'

export interface User {
  code: string
  role: ServerRole
  group: string | null
  lang: Lang | null
  /** только у преподавателя: закреплённые группы; null — главный, видит все */
  scope?: string[] | null
  /** только у студента/специалиста: итоговая диагностика открыта для его группы */
  exit_open?: boolean
  /** только у студента/специалиста: опросник обратной связи открыт для его группы */
  survey_open?: boolean
  /** только у студента/специалиста: согласие на участие в исследовании; null — ещё не ответил (v0.33.0) */
  consent?: boolean | null
}

/** GET /api/teacher/diagnostics — по группам преподавателя */
export interface DiagGroupStatus {
  grp: string
  people: number
  entry_done: number
  exit_done: number
  consent_yes?: number
  consent_no?: number
  /** завершили кейс — итоговая открыта им самим (v0.31.0) */
  case_done?: number
  exit_open: boolean
}

export interface TeacherScope {
  code: string
  /** '*' — все группы */
  groups: string[]
}

/** Редактор кейсов: строка списка (GET /api/teacher/cases) */
export type ReviewStatus = 'draft' | 'biostat' | 'eduExpert' | 'published'
export interface CaseEditRow {
  case_id: string
  saves: number
  last_ts: number | null
  status: ReviewStatus
  note: string
  status_by: string | null
  status_ts: number | null
}

/** Одна сохранённая версия правок (история) */
export interface CaseEditVersion {
  id: number
  lang: Lang
  texts: Record<string, string>
  author: string | null
  ts: number
}

export type AttemptStatus = 'in_progress' | 'completed' | 'disputed' | 'confirmed'

export interface OverviewPerson {
  code: string
  role: ServerRole
  grp: string | null
  case_id: string | null
  step: number | null
  max_step: number | null
  score: number | null
  grade: string | null
  status: AttemptStatus | null
  updated_at: number | null
  tutor_opens: number
}

export interface Dispute {
  id: number
  code: string
  case_id: string
  step: string
  text: string
  ai_score: number | null
  status: 'open' | 'resolved'
  /** ответы студента по этому кейсу (прогресс), чтобы видеть, что оспаривается */
  answers?: Partial<CaseProgress> | null
}

export interface Overview {
  people: OverviewPerson[]
  disputes: Dispute[]
}

export type ExportKind = 'attempts' | 'events' | 'diagnostics' | 'disputes' | 'tutor' | 'consents'

export interface IssuedPassword {
  code: string
  password: string
  group?: string
  role?: ServerRole
}

export interface ImportResult {
  added: IssuedPassword[]
  skipped: string[]
  errors: string[]
}

/** GET /api/teacher/analytics — сырьё для сводки по группе (считается в браузере, GroupAnalytics). */
export interface AnalyticsData {
  people: { code: string; role: ServerRole; grp: string | null; last_active: number | null; agreed?: number | null }[]
  attempts: {
    code: string
    case_id: string
    status: AttemptStatus
    score: number | null
    max_step: number | null
    progress: Partial<CaseProgress> | null
  }[]
  /** код → проценты входной диагностики (первая попытка) */
  diagnostics: Record<string, Record<string, number>>
  /** код → проценты итоговой диагностики (вариант Б) */
  exit?: Record<string, Record<string, number>>
  /** согласие на участие по всем видимым участникам: agreed 1 — да, 0 — нет, null — ещё не ответил */
  consent?: { grp: string | null; agreed: number | null }[]
  /** код → ответы тренажёра «Проверка ИИ» */
  trainer: Record<string, Record<string, AiCheckAnswer>>
}
