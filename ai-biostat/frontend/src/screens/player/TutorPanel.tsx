import type { CaseDefinition } from '@/domain/cases/CaseDefinition'
import type { CodeLang } from '@/domain/progress/types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useServices } from '@/app/ServicesContext'
import { useCaseSession } from './CaseSession'
import { useStepNames } from './steps'
import { TutorChat, useTutorStatus } from '@/ui/TutorChat'
import type { ChatMessage } from '@/api/TutorApi'
import { useCaseLabel } from '../useCaseLabel'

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

/**
 * Шаг 6: студенты не программисты — репетитору передаём шаблон кода, столбцы данных и правильные ответы пропусков,
 * чтобы он мог прямо помочь с кодом (правило 2а в app/tutor.py). Остальные шаги — только название кейса и шага.
 */
function codeContext(def: CaseDefinition, lang: CodeLang): string {
  const cols = def.data.columns.map((c, i) => {
    const v = def.variables.find(x => x.key === c) ?? (def.variables.length === def.data.columns.length ? def.variables[i] : undefined)
    return v ? `${c} (${v.label})` : c
  }).join('; ')
  const answers = def.code.blankAnswers.map((a, i) => `[${i}] = ${a}`).join(', ')
  const template = def.code.templates[lang].join('\n')
  return `. Язык кода: ${lang}. Файл данных: ${def.data.fileName}. Столбцы: ${cols}. Шаблон кода с пропусками [0], [1]:\n${template}\nПравильные ответы для пропусков: ${answers}`
}

export function TutorPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const { label } = useCaseLabel()
  const { research } = useServices()
  const { def, progress, patch } = useCaseSession()
  const blocked = BLOCKED_STEPS.includes(progress.step) ? t(`tutor.blocked${progress.step}`) : ''
  const status = useTutorStatus()
  const stepNames = useStepNames()
  const quick = def.tutor.quick[progress.step] || [t('tutor.defaultQ')]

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
          <TutorChat caseId={def.id} step={progress.step} initialLeft={status.left} quick={quick}
            context={`${label(def.id)} «${def.title}», ${t('tutor.step', { n: progress.step })} «${stepNames[progress.step - 1]}»${progress.step === 6 ? codeContext(def, progress.lang) : ''}`}
            messages={(progress.chat as ChatMessage[]) ?? []} onChange={chat => patch({ chat })}
            onSent={() => patch(c => ({ hints: c.hints + 1 }))} />
          <a className="small" href={TUTOR_URL} target="_blank" rel="noopener" onClick={onOpenTutor} style={{ padding: '0 16px' }}>{t('tutor.chat.gptLink')}</a>
        </>
      ) : (
        <div className="ext">
          <p className="small" style={{ margin: 0 }}>{t('tutor.intro')}</p>
          <a className="btn primary" href={TUTOR_URL} target="_blank" rel="noopener" onClick={onOpenTutor}
            style={{ textAlign: 'center', textDecoration: 'none' }}>{t('tutor.open')}</a>
          <ol><li>{t('tutor.how1')}</li><li>{t('tutor.how2')}</li><li>{t('tutor.how3')}</li></ol>
          <b className="small" style={{ marginTop: 6 }}>{t('tutor.askHere')}</b>
          {(def.tutor.quick[progress.step] || [t('tutor.defaultQ')]).map(q => <CopyQuestion key={`${progress.step}-${q}`} q={q} />)}
        </div>
      )}
      <div className="small muted" style={{ padding: '10px 16px 14px', marginTop: 'auto' }}>
        {t('tutor.counter', { n: progress.hints })}
      </div>
    </aside>
  )
}
