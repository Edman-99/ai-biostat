import { useState } from 'react'
import { writesCode } from '@/domain/scoring/StepScorers'
import { useTranslation } from 'react-i18next'
import { useAppState, useServices } from '@/app/ServicesContext'
import { useCaseSession } from './CaseSession'
import { useStepNames } from './steps'
import { AUTHOR_GPT, TutorChat, useTutorStatus } from '@/ui/TutorChat'
import type { ChatMessage } from '@/api/TutorApi'
import { useCaseLabel } from '../useCaseLabel'
import { caseTutorContext } from '@/domain/tutor/CaseContext'

// «Биостатистика пәнінен ЖИ-репетиторы» — в пилоте внешний GPT, в системе считаем только переходы.
export const TUTOR_URL = 'https://chatgpt.com/g/g-6927183a0bb48191a49dda7e8525f334-biostatistika-p-ninen-zhi-repetitory'

/** Шаги, где репетитор закрыт (решение методиста): 4, 7, 8. */
const BLOCKED_STEPS = [4, 7, 8]

export function CopyQuestion({ q }: { q: string }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const copy = () => {
    try { void navigator.clipboard.writeText(q) } catch { /* нет доступа к буферу */ }
    setCopied(true)
  }
  return <button className="copyq" onClick={copy}><span>{q}</span><span>{copied ? t('tutor.copied') : t('tutor.copy')}</span></button>
}

/** Копирование в буфер: Clipboard API, а если браузер не разрешил — запасной способ через скрытое поле. */
async function copyText(text: string): Promise<void> {
  try { await navigator.clipboard.writeText(text); return } catch { /* нет разрешения — запасной способ */ }
  const ta = document.createElement('textarea')
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'
  document.body.appendChild(ta); ta.select()
  try { document.execCommand('copy') } finally { ta.remove() }
}

/** Скопировать описание кейса для авторского GPT: студент вставляет его первым сообщением — GPT знает данные и код. */
export function CopyContext({ text, label }: { text: string; label?: string }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const copy = () => {
    void copyText(`${t('tutor.copyCaseLead')}\n\n${text}`)
    setCopied(true); setTimeout(() => setCopied(false), 2500)
  }
  return <button className="btn copy-case" onClick={copy}>{copied ? `✓ ${t('tutor.copiedCase')}` : (label ?? t('tutor.copyCase'))}</button>
}

export function TutorPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const { label } = useCaseLabel()
  const { research } = useServices()
  const { def, progress, patch } = useCaseSession()
  const blocked = BLOCKED_STEPS.includes(progress.step) ? t(`tutor.blocked${progress.step}`) : ''
  const status = useTutorStatus()
  const stepNames = useStepNames()
  // специалист на шаге 6 кода не видит — вопросы о результате, а не о функциях R/Python (v0.34.0)
  const specialist6 = !writesCode(useAppState().me?.role === 'specialist' ? 'post' : 'pre') && progress.step === 6
  const quick = specialist6 ? t('tutor.quickPost6', { returnObjects: true }) as string[] : def.tutor.quick[progress.step] || [t('tutor.defaultQ')]

  const onOpenTutor = () => {
    patch(c => ({ hints: c.hints + 1 }))
    research.track('tutor_open')
  }

  return (
    <aside className={`tutor ${open ? 'open' : ''}`} aria-label={t('tutor.aside')}>
      <header>
        <div className="spread"><b>{t('tutor.title')}</b><button className="btn ghost small" id="tclose" aria-label={t('tutor.collapse')} onClick={onClose}>✕</button></div>
        <div className="chips"><span className="chip">{label(def.id)}</span><span className="chip">{t('tutor.step', { n: progress.step })}</span><span className="chip">{def.data.fileName}</span></div>
      </header>
      {blocked ? <div className="locked-ai">{blocked}</div> : status?.enabled ? (
        <>
          {/* v0.32.3 (решение автора 08.12.2026): 1 — авторский GPT (основной, акт внедрения), 2 — встроенный чат */}
          {AUTHOR_GPT && (
            <div className="ext gpt-main">
              <b className="small">{t('tutor.firstTitle')}</b>
              <CopyContext text={caseTutorContext(def, { caseLabel: label(def.id), codeLang: progress.lang, step: progress.step, stepName: stepNames[progress.step - 1] })} />
              <a className="btn primary" href={TUTOR_URL} target="_blank" rel="noopener" onClick={onOpenTutor}
                style={{ textAlign: 'center', textDecoration: 'none' }}>{t('tutor.open')}</a>
            </div>
          )}
          {<b className="small tutor-second">{t(AUTHOR_GPT ? 'tutor.secondTitle' : 'tutor.mainTitle')}</b>}
          <TutorChat caseId={def.id} step={progress.step} initialLeft={status.left} quick={quick}
            context={caseTutorContext(def, { caseLabel: label(def.id), codeLang: progress.lang, step: progress.step, stepName: stepNames[progress.step - 1] })}
            messages={(progress.chat as ChatMessage[]) ?? []} onChange={chat => patch({ chat })}
            onSent={() => patch(c => ({ hints: c.hints + 1 }))} />
        </>
      ) : (
        <div className="ext">
          <p className="small" style={{ margin: 0 }}>{t('tutor.intro')}</p>
          <CopyContext text={caseTutorContext(def, { caseLabel: label(def.id), codeLang: progress.lang, step: progress.step, stepName: stepNames[progress.step - 1] })} />
          <a className="btn primary" href={TUTOR_URL} target="_blank" rel="noopener" onClick={onOpenTutor}
            style={{ textAlign: 'center', textDecoration: 'none' }}>{t('tutor.open')}</a>
          <ol><li>{t('tutor.how1')}</li><li>{t('tutor.how2')}</li><li>{t('tutor.how3')}</li></ol>
          <b className="small" style={{ marginTop: 6 }}>{t('tutor.askHere')}</b>
          {quick.map(q => <CopyQuestion key={`${progress.step}-${q}`} q={q} />)}
        </div>
      )}
      <div className="small muted" style={{ padding: '10px 16px 14px', marginTop: 'auto' }}>
        {t('tutor.counter', { n: progress.hints })}
      </div>
    </aside>
  )
}
