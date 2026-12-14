import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useServices } from '@/app/ServicesContext'
import type { ChatMessage } from '@/api/TutorApi'
import { CopyContext, CopyQuestion, TUTOR_URL } from '@/screens/player/TutorPanel'
import { PageHead } from '@/ui/AppShell'
import { Note } from '@/ui/common'
import { AUTHOR_GPT, TutorChat, useTutorStatus } from '@/ui/TutorChat'
import { LearnerShell } from './LearnerShell'
import { useLang } from '@/core/i18n'
import { pick } from '@/core/localized'
import { caseTutorContext } from '@/domain/tutor/CaseContext'
import { useCaseLabel } from './useCaseLabel'
import { useCaseResults } from './useCaseResults'

/** Раздел «AI-репетитор»: встроенный чат (Claude Haiku через наш сервер); без него — ссылка на авторский GPT. */
export function TutorScreen() {
  const { t } = useTranslation()
  const { research, cases } = useServices()
  const lang = useLang()
  const { label } = useCaseLabel()
  const status = useTutorStatus()
  const [chat, setChat] = useState<ChatMessage[]>([])
  // о каком кейсе вопрос: репетитор получает всё о кейсе (данные, код, результат) и не просит «загрузить файл»
  const myCases = useCaseResults().filter(r => r.status !== 'empty' && !r.locked)
  const [caseId, setCaseId] = useState('')
  const def = caseId ? cases.get(caseId, lang) : undefined
  const context = def
    ? caseTutorContext(def, { caseLabel: label(def.id), codeLang: (myCases.find(r => r.entry.id === caseId)?.progress?.lang) ?? 'R' })
    : t('tutorPage.title')
  const examples = t('tutorPage.examples', { returnObjects: true }) as string[]
  const showGpt = AUTHOR_GPT || (status !== null && !status.enabled)
  // v0.32.3: авторский GPT — основной (большая кнопка); встроенный чат справа — второй
  const gpt = (
    <>
      {status?.enabled && <b className="small" style={{ display: 'block', marginTop: 18 }}>{t('tutor.firstTitle')}</b>}
      <a className="btn primary big" href={TUTOR_URL} target="_blank" rel="noopener"
        onClick={() => research.trackSection('tutor_open')}
        style={{ textDecoration: 'none', display: 'inline-flex', marginTop: status?.enabled ? 8 : 18 }}>
        {t('tutor.open')}
      </a>
    </>
  )

  return (
    <LearnerShell>
      <PageHead eyebrow={t('tutorPage.eyebrow')} title={t('tutorPage.title')} lead={t('tutorPage.lead')} />
      <div className="two-col">
        <div>
          <div className="principle">
            <span aria-hidden="true">✦</span>
            <p><b>{t('tutorPage.principleTitle')}</b>{t('tutorPage.principle')}</p>
          </div>
          {/* основной — авторский GPT; встроенный чат справа — второй */}
          {showGpt && gpt}
          {showGpt && status?.enabled && def && <div style={{ marginTop: 10 }}><CopyContext text={context} /></div>}
          {showGpt && <ol className="how"><li>{t('tutor.how1')}</li><li>{t('tutor.how2')}</li><li>{t('tutorPage.how3')}</li></ol>}
          <Note kind="warn">{t('tutorPage.blocked')}</Note>
          <p className="small muted">{status?.enabled ? t('tutor.chat.privacy') : t('tutorPage.privacy')}</p>
        </div>
        {status?.enabled ? (
          <div className="panel tutor-page-chat">
            {<b className="small tutor-second" style={{ padding: '14px 16px 0' }}>{t(AUTHOR_GPT ? 'tutor.secondTitle' : 'tutor.mainTitle')}</b>}
            <label className="small tutor-case-pick">{t('tutorPage.caseQ')}
              <select className="t" value={caseId} onChange={e => setCaseId(e.target.value)}>
                <option value="">{t('tutorPage.caseNone')}</option>
                {myCases.map(r => <option key={r.entry.id} value={r.entry.id}>{label(r.entry.id)} — {pick(r.entry.title, lang)}</option>)}
              </select>
            </label>
            <TutorChat caseId={caseId || null} step={null} context={context} messages={chat} onChange={setChat}
              quick={examples} initialLeft={status.left} />
          </div>
        ) : (
          <div className="panel">
            <label className="small tutor-case-pick" style={{ padding: 0, marginBottom: 10 }}>{t('tutorPage.caseQ')}
              <select className="t" value={caseId} onChange={e => setCaseId(e.target.value)}>
                <option value="">{t('tutorPage.caseNone')}</option>
                {myCases.map(r => <option key={r.entry.id} value={r.entry.id}>{label(r.entry.id)} — {pick(r.entry.title, lang)}</option>)}
              </select>
            </label>
            {def && <div style={{ marginBottom: 16 }}><CopyContext text={context} /></div>}
            <h3>{t('tutorPage.examplesTitle')}</h3>
            <p className="small muted">{t('tutorPage.examplesLead')}</p>
            <div style={{ display: 'grid', gap: 8 }}>
              {examples.map(q => <CopyQuestion key={q} q={q} />)}
            </div>
          </div>
        )}
      </div>
    </LearnerShell>
  )
}
