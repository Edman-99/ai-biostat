import { useTranslation } from 'react-i18next'
import { Fragment } from 'react'
import { useAppState } from '@/app/ServicesContext'
import type { VarType } from '@/domain/cases/CaseDefinition'
import { Note } from '@/ui/common'
import { useCaseSession } from '../CaseSession'
import { StepFooter } from '../StepFooter'

const TYPES: VarType[] = ['q', 'n', 'o', 'b', 'id']

interface GuideItem { name: string; def: string; ex: string }

/** Памятка: типы переменных с примерами и что такое исход (открыта сразу — студенты путались). */
function TypesGuide() {
  const { t } = useTranslation()
  const items = t('step3.guide', { returnObjects: true }) as GuideItem[]
  return (
    <details className="panel types-guide" open>
      <summary><b>{t('step3.guideTitle')}</b></summary>
      <dl>
        {items.map(it => (
          <Fragment key={it.name}>
            <dt>{it.name}</dt>
            <dd>{it.def} <span className="muted">{t('step3.example')}: {it.ex}</span></dd>
          </Fragment>
        ))}
      </dl>
      <p style={{ margin: '12px 0 0' }}><b>{t('step3.outcomeTitle')}.</b> {t('step3.outcomeText')}</p>
    </details>
  )
}

export function Step3Types() {
  const { t } = useTranslation()
  const { def, progress: c, level, patch, go } = useCaseSession()
  // преподаватель смотрит кейс в предпросмотре — ему показываем правильные ответы
  const isTeacher = useAppState().me?.role === 'teacher'
  const ro = c.locked
  const vars = def.variables
  const done = vars.filter(v => c.types[v.key]).length
  const outcomes = [def.outcome, ...(def.outcomeAlso ?? [])]

  return (
    <>
      <h2>{t('step3.title')}</h2>
      <p>{t('step3.intro')}</p>
      <TypesGuide />
      {isTeacher && <Note kind="ok">{t('step3.keyNote')}</Note>}
      <div className="types">
        <span className="h">{t('step3.variable')}</span><span className="h">{t('step3.type')}</span>
        {vars.map(v => (
          <Fragment key={v.key}>
            <span>
              <code>{v.key}</code> <span className="muted small">{v.label}</span>
              {c.outcome === v.key && <span className="tag outcome-tag">{t('step3.outcomeRadio')}</span>}
              {isTeacher && (
                <span className="type-key small">
                  ✓ {t('step3.key', { type: [v.expected, ...(v.accepted ?? [])].map(k => t(`step3.types.${k}`)).join(' / ') })}
                  {outcomes.includes(v.key) && <> · <b>{t('step3.keyOutcome')}</b></>}
                </span>
              )}
            </span>
            <select className="t" disabled={ro} aria-label={t('step3.typeAria', { label: v.label })} value={c.types[v.key] || ''}
              onChange={e => patch({ types: { ...c.types, [v.key]: e.target.value } })}>
              <option value="">{t('step3.choose')}</option>
              {TYPES.map(k => <option key={k} value={k}>{t(`step3.types.${k}`)}</option>)}
              {level === 'post' && <option value="other">{t('step3.other')}</option>}
            </select>
          </Fragment>
        ))}
      </div>
      {/* исход — один отдельный выбор (раньше кружок «исход» стоял в каждой строке и путал) */}
      <div className="panel outcome-pick">
        <label htmlFor="outcome"><b>{t('step3.outcomeQ')}</b></label>
        <p className="small muted" style={{ margin: '4px 0 8px' }}>{t('step3.outcomeQHint')}</p>
        <select id="outcome" className="t" disabled={ro} value={c.outcome ?? ''} onChange={e => patch({ outcome: e.target.value || null })}>
          <option value="">{t('step3.choose')}</option>
          {vars.map(v => <option key={v.key} value={v.key}>{v.key} — {v.label}</option>)}
        </select>
      </div>
      <p className="small muted" style={{ marginTop: 10 }}>{t('step3.done', { done, total: vars.length })}</p>
      <StepFooter canNext={done === vars.length && !!c.outcome}
        why={t('step3.why', { n: vars.length })} onNext={() => go(4)} />
    </>
  )
}
