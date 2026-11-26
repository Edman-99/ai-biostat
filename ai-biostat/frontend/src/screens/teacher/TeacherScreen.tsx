import { useTranslation } from 'react-i18next'
import { useAppState, useServices } from '@/app/ServicesContext'
import { AppShell } from '@/ui/AppShell'
import { AllCasesTab } from './AllCasesTab'
import { AnalyticsTab } from './AnalyticsTab'
import { CaseBuilderTab } from './CaseBuilderTab'
import { DiagnosticsTab } from './DiagnosticsTab'
import { EditorTab } from './EditorTab'
import { ParticipantsTab } from './ParticipantsTab'
import { ReviewTab } from './ReviewTab'
import { useOverview } from './useOverview'
import { SurveyTab } from './SurveyTab'

type Tab = 'review' | 'analytics' | 'groups' | 'cases' | 'builder' | 'editor' | 'diag' | 'survey'
const TABS: Tab[] = ['review', 'analytics', 'groups', 'cases', 'builder', 'editor', 'diag', 'survey']
/** «Все кейсы» по папкам ОП — только главному преподавателю (видит все группы) */
const ADMIN_ONLY: Tab[] = ['cases', 'builder']

export function TeacherScreen() {
  const { t } = useTranslation()
  const { app, session } = useServices()
  const { teacherTab, me } = useAppState()
  const isAdmin = me?.scope === null || me?.scope === undefined
  const tabs = TABS.filter(k => isAdmin || !ADMIN_ONLY.includes(k))
  const tab = (tabs.includes(teacherTab as Tab) ? teacherTab : 'review') as Tab
  const overview = useOverview()
  const openDisputes = overview.data?.disputes.length ?? 0

  const select = (k: string) => {
    app.setTeacherTab(k)
    if (k === 'review' || k === 'groups') overview.reload()
  }

  return (
    <AppShell
      items={tabs.map(k => ({
        key: k,
        label: t(`teacher.tabs.${k}`),
        badge: k === 'review' && openDisputes > 0 ? <span className="side-badge">{openDisputes}</span> : undefined,
      }))}
      current={tab}
      onSelect={select}
      topExtra={<button className="btn ghost small" onClick={() => session.logout()}>{t('common.logout')}</button>}
    >
      {tab === 'review' && <ReviewTab overview={overview} />}
      {tab === 'analytics' && <AnalyticsTab />}
      {tab === 'cases' && <AllCasesTab />}
      {tab === 'builder' && <CaseBuilderTab />}
      {tab === 'editor' && <EditorTab />}
      {tab === 'diag' && <DiagnosticsTab />}
      {tab === 'groups' && <ParticipantsTab overview={overview} />}
      {tab === 'survey' && <SurveyTab />}
    </AppShell>
  )
}
