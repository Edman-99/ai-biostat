import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LEARNER_SECTIONS, type Screen } from '@/app/AppStore'
import { useAppState, useServices } from '@/app/ServicesContext'
import { AppShell } from '@/ui/AppShell'

/** Разделы студента и специалиста: Обзор, Диагностика, Кейсы, Репетитор, Анализ, Проверка ИИ, Прогресс, Опросник. */
export function LearnerShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { app, session } = useServices()
  const { screen, me, exit } = useAppState()
  return (
    <AppShell
      // «Опросник» — в меню всегда (решение автора 27.11.2026); метка, когда преподаватель открыл его группе
      items={LEARNER_SECTIONS.map(s => ({
        key: s, label: t(`nav.${s}`),
        // v0.32.1: метка и у «Диагностики», пока итоговая открыта, но не пройдена
        badge: s === 'survey' && me?.survey_open ? <span className="side-badge" aria-label={t('survey.openBadge')}>●</span>
          : s === 'exitres' && me?.exit_open && !exit.done ? <span className="side-badge" aria-label={t('diag.exitBadge')}>●</span> : undefined,
      }))}
      current={screen}
      onSelect={key => app.navigate(key as Screen)}
      topExtra={<button className="btn ghost small" onClick={() => session.logout()}>{t('common.logout')}</button>}
    >
      {children}
    </AppShell>
  )
}
