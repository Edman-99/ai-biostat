import { Fragment, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useServices } from '@/app/ServicesContext'
import { useIsPhone } from '@/core/useMediaQuery'
import type { CodeLang } from '@/domain/progress/types'
import { Note } from '@/ui/common'
import { useCaseSession } from '../CaseSession'
import { StepFooter } from '../StepFooter'

const otherLang = (l: CodeLang): CodeLang => (l === 'R' ? 'Python' : 'R')

/**
 * Шаблон кода: [0], [1] … превращаются в поля для пропусков. Если ответ — название столбца данных (так во всех кейсах
 * пилота), пропуск — выпадающий список столбцов: студент выбирает переменную, а не угадывает написание.
 */
function TemplateEditor({ lines, blanks, readOnly, onChange, columns, answers }: {
  lines: string[]; blanks: string[]; readOnly: boolean; onChange: (i: number, v: string) => void; columns: string[]; answers: string[]
}) {
  const { t } = useTranslation()
  return (
    <div className="editor" style={{ marginTop: 12 }}>
      {lines.map((line, li) => (
        <Fragment key={li}>
          {line.split(/\[(\d)\]/).map((part, pi) => {
            if (pi % 2 === 0) return <Fragment key={pi}>{part}</Fragment>
            const i = Number(part)
            const label = t('step6.blank', { n: i + 1 })
            if (columns.includes(answers[i])) {
              return (
                <select key={pi} className="blank" aria-label={label} disabled={readOnly} value={blanks[i] ?? ''}
                  onChange={e => onChange(i, e.target.value)}>
                  <option value="">{`▾ ${label}`}</option>
                  {columns.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              )
            }
            return <input key={pi} className="blank" aria-label={label} placeholder={label} readOnly={readOnly}
              value={blanks[i] ?? ''} onChange={e => onChange(i, e.target.value.trim())} />
          })}
          {li < lines.length - 1 && '\n'}
        </Fragment>
      ))}
    </div>
  )
}

function ResultChart({ title, bars }: { title: string; bars: [string, number][] }) {
  return (
    <div className="hbars" role="img" aria-label={title}>
      {bars.map(([label, v]) => (
        <div className="hb" key={label}><span>{label}</span><div className="hbt"><i style={{ width: `${v}%` }} /></div>
          <b>{String(v).replace('.', ',')}%</b></div>
      ))}
    </div>
  )
}

/** Подсказка над кодом: что такое пропуски и какие столбцы есть в данных (с подписями из шага 3). */
function ColumnsHelp({ columns, labels, template, file }: { columns: string[]; labels: Record<string, string>; template: boolean; file: string }) {
  const { t } = useTranslation()
  return (
    <details className="panel code-help" open>
      <summary><b>{t(template ? 'step6.helpTitle' : 'step6.helpTitleFree')}</b></summary>
      <p className="small" style={{ margin: '8px 0' }}>{t(template ? 'step6.helpText' : 'step6.helpTextFree', { file })}</p>
      <div className="cols-list">
        {columns.map(c => <div key={c}><code>{c}</code><span className="muted small">{labels[c] ?? ''}</span></div>)}
      </div>
    </details>
  )
}

export function Step6Code() {
  const { t } = useTranslation()
  const { codeRunner, research } = useServices()
  const { def, progress: c, level, patch, go, openTutor } = useCaseSession()
  const phone = useIsPhone()
  const [running, setRunning] = useState(-1)
  const freeMode = level === 'post' && !c.shown
  const columns = def.data.columns
  const labels: Record<string, string> = Object.fromEntries(columns.map((col, i) => {
    const v = def.variables.find(x => x.key === col) ?? (def.variables.length === columns.length ? def.variables[i] : undefined)
    return [col, v?.label ?? '']
  }))

  // На телефоне WebR не работает — только Python
  useEffect(() => { if (phone && c.lang === 'R') patch({ lang: 'Python', ran: false }) }, [phone, c.lang, patch])

  const [loading, setLoading] = useState(false)
  // вывод неудачного запуска (ошибка или «не тот анализ») — только на экране, в прогресс не сохраняется
  const [failOut, setFailOut] = useState('')

  const run = async () => {
    patch(p => ({ runs: p.runs + 1, codeErr: '', ran: false }))
    setFailOut('')
    const result = await codeRunner.run(
      { def, lang: c.lang, mode: freeMode ? 'free' : 'template', blanks: c.blanks, code: c.free },
      setRunning, info => setLoading(info === 'loading'),
    )
    setRunning(-1); setLoading(false)
    research.track('code_run', { lang: c.lang, ok: result.ok, kind: result.ok ? 'ok' : result.kind, simulated: !!result.simulated })
    if (result.ok) { patch({ ran: true, out: result.output, simulated: !!result.simulated }); return }
    setFailOut(result.output?.trim() ?? '')
    const message = result.kind === 'wrong' ? t('step6.wrongAnalysis')
      : result.kind === 'timeout' ? t('step6.timeout')
        : result.error
    patch({ codeErr: message })
  }

  const showCode = () => patch({ shown: true, blanks: [...def.code.blankAnswers], codeErr: '' })

  return (
    <>
      <h2>{t('step6.title')}</h2>
      <div className="spread">
        <p style={{ margin: 0 }}>{level === 'post' ? t('step6.introPost') : t('step6.introPre')}</p>
        <div className="seg" role="group" aria-label={t('step6.lang')}>
          {(['R', 'Python'] as CodeLang[]).map(l => (
            <button key={l} aria-pressed={c.lang === l} disabled={l === 'R' && phone}
              title={l === 'R' && phone ? t('step6.phoneOnly') : undefined}
              onClick={() => { setFailOut(''); patch({ lang: l, ran: false, codeErr: '' }) }}>{l}</button>
          ))}
        </div>
      </div>
      {phone && <Note kind="warn">{t('step6.phoneNote')}</Note>}
      <ColumnsHelp columns={columns} labels={labels} template={!freeMode} file={def.data.fileName} />

      {freeMode
        ? <div className="editor" style={{ marginTop: 12 }}>
            <textarea aria-label={t('step6.code')} value={c.free} onChange={e => patch({ free: e.target.value })}
              placeholder={c.lang === 'R' ? t('step6.phR') : t('step6.phPython')} />
          </div>
        : <TemplateEditor lines={def.code.templates[c.lang]} blanks={c.blanks} readOnly={c.shown} columns={columns} answers={def.code.blankAnswers}
            onChange={(i, v) => { setFailOut(''); patch(p => { const b = [...p.blanks]; b[i] = v; return { blanks: b } }) }} />}

      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn" disabled={running >= 0} onClick={run}>▶ {t('step6.run')}</button>
        <span className="small muted">{t('step6.runs', { n: c.runs })}</span>
        {c.runs >= 3 && !c.ran && !c.shown && <button className="btn ghost" onClick={showCode}>{t('step6.showCode')}</button>}
      </div>
      {loading && <Note>{t(c.lang === 'R' ? 'step6.loadingR' : 'step6.loadingPython')}</Note>}
      {running >= 0 && (
        <div className="stages">
          {(t('step6.stages', { returnObjects: true }) as string[]).map((s, i) => <div key={s} className={i < running ? 'ok' : i === running ? 'on' : 'wait'}>{s}</div>)}
        </div>
      )}
      {c.codeErr && (
        <Note kind="bad"><b>{t('step6.error')}</b> <span style={{ whiteSpace: 'pre-wrap' }}>{c.codeErr}</span> <button className="btn ghost" onClick={openTutor}>{t('step6.explain')}</button></Note>
      )}
      {c.codeErr && failOut && <div className="out">{failOut}</div>}
      {c.ran && (
        <>
          {c.simulated && <Note kind="warn">{t('step6.simulatedNote')}</Note>}
          <div className="out">{c.out || def.code.outputs[c.lang]}</div>
          <ResultChart {...def.code.chart} />
          <p className="small muted">{t('step6.otherLang', { lang: otherLang(c.lang) })}</p>
        </>
      )}
      <StepFooter canNext={c.ran} why={t('step6.why')} onNext={() => go(7)} />
    </>
  )
}
