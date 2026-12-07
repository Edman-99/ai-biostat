import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { useServices } from '@/app/ServicesContext'
import type { Dispute } from '@/api/types'
import { Note, Who } from '@/ui/common'
import type { OverviewState } from './useOverview'
import { useCaseLabel } from '../useCaseLabel'
import { useStepNames } from '../player/steps'
import { useLang } from '@/core/i18n'
import type { Lang } from '@/api/types'
import { toRegExp } from '@/domain/cases/CaseDefinition'
import { newCaseProgress, type CaseProgress, type Level } from '@/domain/progress/types'
import { minInterpretationWords } from '@/domain/scoring/StepScorers'
import { wordCount } from '@/core/text'

/**
 * Язык, на котором студент проходил кейс: тексты кейса (методы, фрагменты ИИ, рубрика, эталон) в разборе показываем
 * на нём, а не на языке преподавателя — иначе ответ студента по-казахски, а кейс по-русски (v0.30.4).
 */
function studentLang(d: Dispute, fallback: Lang): Lang {
  const text = `${d.step} ${d.answers?.interp ?? ''} ${d.answers?.question ?? ''} ${d.answers?.fix ?? ''}`
  if (/[әғқңөұүһіӘҒҚҢӨҰҮҺІ]/.test(text)) return 'kk'
  if (/^\s*Step\b/i.test(d.step)) return 'en'
  if (/[а-яё]/i.test(text)) return 'ru'
  return fallback
}

/**
 * Разбор оценки ИИ (v0.30.4): баллы по шагам той же логикой, что у студента в дебрифинге, и за что сняты баллы —
 * пункты рубрики вывода (шаг 7), число слов, проверка ИИ (шаг 8). Преподаватель видит, где «ошибка».
 */
function AiScoreBreakdown({ d }: { d: Dispute }) {
  const { t } = useTranslation()
  const { cases, scorer } = useServices()
  const lang = useLang()
  if (!d.answers) return null
  let def: ReturnType<typeof cases.get> | undefined
  try { def = cases.get(d.case_id, studentLang(d, lang)) } catch { def = undefined }
  if (!def) return null
  const level: Level = d.code.startsWith('S-') ? 'post' : 'pre'
  const p: CaseProgress = { ...newCaseProgress(), ...d.answers } as CaseProgress
  const sheet = scorer.score(def, p, level)
  const words = wordCount(p.interp), minWords = minInterpretationWords(level)
  const checklist = def.interpretation.checklist.map(c => ({ label: c.label, ok: toRegExp(c.pattern).test(p.interp) }))
  const fragOk = p.frag === def.aiTrap.wrongIndex
  const fixOk = toRegExp(def.aiTrap.explanation).test(p.fix)
  return (
    <details className="dispute-answers" open>
      <summary className="small"><b>{t('teacher.review.breakdown', { total: sheet.total })}</b></summary>
      <div className="score-grid">
        {sheet.steps.map(s => (
          <div key={s.key} className={s.value < s.max ? 'lost' : ''}>
            <span className="small">{t(`score.${s.key}`)}</span> <b className="small">{s.value} / {s.max}</b>
          </div>
        ))}
      </div>
      <div className="dispute-answer">
        <div className="small muted">{t('teacher.review.interpRubric')}</div>
        <ul className="rubric-list">
          {checklist.map(c => <li key={c.label}>{c.ok ? '✓' : '✗'} {c.label} <span className="muted small">({c.ok ? '+5' : '0'})</span></li>)}
          <li>{words >= minWords ? '✓' : '✗'} {t('teacher.review.words', { n: words, min: minWords })} <span className="muted small">({words >= minWords ? '+5' : '0'})</span></li>
        </ul>
      </div>
      <div className="dispute-answer">
        <div className="small muted">{t('teacher.review.aiRubric')}</div>
        <ul className="rubric-list">
          <li>{fragOk ? '✓' : '✗'} {t('teacher.review.fragFound')} <span className="muted small">({fragOk ? '+8' : '0'})</span>
            {!fragOk && <div className="small muted">{t('teacher.review.rightFrag')}: «{def.aiTrap.fragments[def.aiTrap.wrongIndex]}»</div>}</li>
          <li>{fixOk ? '✓' : '✗'} {t('teacher.review.fixOk')} <span className="muted small">({fixOk ? '+7' : '0'})</span></li>
        </ul>
      </div>
      <p className="small muted" style={{ margin: '6px 0 0' }}>{t('teacher.review.reference')}: {def.debrief.referenceConclusion}</p>
    </details>
  )
}

/** Ответы студента по оспариваемому кейсу: шаги 2–8; оспариваемый шаг выделен (v0.30.3 — раньше ответа не было видно). */
function StudentAnswers({ d }: { d: Dispute }) {
  const { t } = useTranslation()
  const { cases } = useServices()
  const lang = useLang()
  const stepNames = useStepNames()
  const c = d.answers
  if (!c) return <p className="small muted" style={{ margin: '8px 0 0' }}>{t('teacher.review.noAnswers')}</p>
  let def: ReturnType<typeof cases.get> | undefined
  try { def = cases.get(d.case_id, studentLang(d, lang)) } catch { def = undefined }
  const disputedStep = Number((d.step.match(/\d+/) ?? [])[0]) || null
  const method = c.m?.choice != null
    ? `${def?.method.options[c.m.choice] ?? `#${c.m.choice + 1}`}${c.m.ok ? '' : ` — ${t('report.methodNotOk')}`}` : ''
  const trap = c.frag != null ? `«${def?.aiTrap.fragments[c.frag] ?? `#${c.frag + 1}`}» — ${c.fix ?? ''}` : ''
  // шаг 2: отмеченные строки (✓ — там ошибка) и ненайденные ошибки; шаг 3: выбранный тип ↔ верный, исход
  const errs = def?.data.errors ?? {}
  const flags = c.flags ?? []
  const missed = Object.keys(errs).map(Number).filter(id => !flags.includes(id))
  const step2 = flags.length || missed.length ? [
    ...flags.map(id => errs[id] ? `✓ id ${id} — ${errs[id]}` : `✗ id ${id} — ${t('teacher.review.noError')}`),
    ...(missed.length ? [`${t('teacher.review.missed')}: ${missed.map(id => `id ${id} (${errs[id]})`).join('; ')}`] : []),
  ].join('\n') : ''
  const typeName = (k?: string) => (k ? t(`step3.types.${k}`, { defaultValue: k }) : '—')
  const outcomes = def ? [def.outcome, ...(def.outcomeAlso ?? [])] : []
  const step3 = def && (Object.keys(c.types ?? {}).length || c.outcome) ? [
    ...def.variables.map(v => {
      const got = c.types?.[v.key]
      const ok = got === v.expected || (v.accepted ?? []).includes(got as never)
      return `${ok ? '✓' : '✗'} ${v.label}: ${typeName(got)}${ok ? '' : ` (${t('teacher.review.right')}: ${typeName(v.expected)})`}`
    }),
    `${outcomes.includes(c.outcome ?? '') ? '✓' : '✗'} ${t('step3.outcomeRadio')}: ${def.variables.find(v => v.key === c.outcome)?.label ?? '—'}`,
  ].join('\n') : ''
  const rows: [number, string, boolean][] = [
    [2, step2, false],
    [3, step3, false],
    [4, c.question ?? '', false],
    [5, method, false],
    [6, c.out ?? '', true],
    [7, c.interp ?? '', false],
    [8, trap, false],
  ]
  return (
    <details className="dispute-answers" open>
      <summary className="small"><b>{t('teacher.review.answers')}</b></summary>
      {rows.map(([n, text, mono]) => (
        <div key={n} className={`dispute-answer ${n === disputedStep ? 'hot' : ''}`}>
          <div className="small muted">{t('report.stepN', { n, name: stepNames[n - 1] })}{n === disputedStep ? ` · ${t('teacher.review.disputedTag')}` : ''}</div>
          {mono ? <pre className="out" style={{ margin: '4px 0 0', maxHeight: 180 }}>{text.trim() || '—'}</pre>
            : <p style={{ margin: '4px 0 0', whiteSpace: 'pre-wrap' }}>{text.trim() || '—'}</p>}
        </div>
      ))}
    </details>
  )
}

function DisputeRow({ d, onDone }: { d: Dispute; onDone: () => void }) {
  const { t } = useTranslation()
  const { ref } = useCaseLabel()
  const { teacher } = useServices()
  const [score, setScore] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  const resolve = async (decision: 'keep' | 'change') => {
    if (!reason.trim()) { setError(t('teacher.review.reasonRequired')); return }
    try {
      await teacher.resolveDispute(d.id, decision, decision === 'change' && score !== '' ? Number(score) : null, reason.trim())
      onDone()
    } catch (e) { setError((e as Error).message) }
  }

  return (
    <div className="qrow" style={{ gridTemplateColumns: '1fr' }}>
      <div>
        <b><Who p={d} /> · {t('teacher.review.case', { id: ref(d.case_id) })} · {d.step}</b> <span className="tag" style={{ color: 'var(--bad)' }}>{t('teacher.review.disputedTag')}</span>
        <div className="small muted">{t('teacher.review.aiScore', { score: d.ai_score ?? '—' })} · {t('teacher.review.studentSays')} «{d.text}»</div>
        <AiScoreBreakdown d={d} />
        <StudentAnswers d={d} />
      </div>
      <div className="row">
        <input className="t" type="number" min={0} max={100} placeholder={t('teacher.review.newScore')} style={{ width: 140 }} value={score} onChange={e => setScore(e.target.value)} />
        <textarea className="t" style={{ minHeight: 44, flex: 1 }} placeholder={t('teacher.review.reason')} value={reason}
          onChange={e => { setReason(e.target.value); setError('') }} />
      </div>
      {error && <div className="hint" style={{ color: 'var(--bad)' }}>{error}</div>}
      <div className="row">
        <button className="btn" onClick={() => resolve('keep')}>{t('teacher.review.keep')}</button>
        <button className="btn primary" onClick={() => resolve('change')}>{t('teacher.review.change')}</button>
      </div>
    </div>
  )
}

export function ReviewTab({ overview }: { overview: OverviewState }) {
  const { t } = useTranslation()
  const { ref } = useCaseLabel()
  const { teacher } = useServices()
  const { data, error, reload } = overview
  const disputes = data?.disputes ?? []
  const pending = (data?.people ?? []).filter(p => p.status === 'completed')

  return (
    <>
      <div className="spread"><h1>{t('teacher.tabs.review')}</h1><button className="btn" onClick={reload}>{t('common.refresh')}</button></div>
      <p className="muted">{t('teacher.review.intro')}</p>
      {error && <Note kind="bad">{error}</Note>}
      {!data && <p className="muted">{t('common.loading')}</p>}

      <h3>{t('teacher.review.disputes', { n: disputes.length })}</h3>
      <div className="panel">
        {disputes.length ? disputes.map(d => <DisputeRow key={d.id} d={d} onDone={reload} />)
          : <p className="muted small" style={{ margin: 0 }}>{t('teacher.review.noDisputes')}</p>}
      </div>

      <h3 style={{ marginTop: 22 }}>{t('teacher.review.pending', { n: pending.length })}</h3>
      <div className="panel">
        {pending.length ? pending.map(p => (
          <div className="qrow" key={`${p.code}|${p.case_id}`}>
            <div><b><Who p={p} /> · {t('teacher.review.case', { id: ref(p.case_id ?? '') })}</b> <span className="tag">{t('teacher.review.prelimTag')}</span>
              <div className="small muted">{t('teacher.review.points', { score: p.score ?? '—' })} · {p.grade ?? ''}</div></div>
            <button className="btn primary" onClick={() => teacher.confirm(p.code, p.case_id!).then(reload)}>{t('teacher.review.confirm')}</button>
          </div>
        )) : <p className="muted small" style={{ margin: 0 }}>{t('teacher.review.noPending')}</p>}
      </div>
    </>
  )
}
