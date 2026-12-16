import { Fragment, useEffect, useState } from 'react'
import { writesCode } from '@/domain/scoring/StepScorers'
import { useTranslation } from 'react-i18next'
import { useServices } from '@/app/ServicesContext'
import { useIsPhone } from '@/core/useMediaQuery'
import type { CodeLang } from '@/domain/progress/types'
import { Note } from '@/ui/common'
import { useCaseSession } from '../CaseSession'
import { StepFooter } from '../StepFooter'

const otherLang = (l: CodeLang): CodeLang => (l === 'R' ? 'Python' : 'R')

/**
 * Шаблон кода: [0], [1] … — ячейки-пропуски. Ячейка, ответ которой — столбец данных (так во всех кейсах пилота),
 * заполняется кликом: студент выбирает ячейку и нажимает переменную в списке под кодом (VariablePicker).
 * Пропуск с другим ответом (возможен в кейсах из конструктора) — обычное поле ввода.
 */
function TemplateEditor({ lines, blanks, readOnly, onChange, columns, answers, active, onActivate, order }: {
  lines: string[]; blanks: string[]; readOnly: boolean; onChange: (i: number, v: string) => void
  columns: string[]; answers: string[]; active: number; onActivate: (i: number) => void; order: number[]
}) {
  const { t } = useTranslation()
  return (
    <div className="editor" style={{ marginTop: 12 }}>
      {lines.map((line, li) => (
        <Fragment key={li}>
          {line.split(/\[(\d)\]/).map((part, pi) => {
            if (pi % 2 === 0) return <Fragment key={pi}>{part}</Fragment>
            const i = Number(part)
            const n = order.indexOf(i) + 1   // номер ячейки — как она идет в коде
            const label = t('step6.blank', { n })
            if (columns.includes(answers[i])) {
              const value = blanks[i] ?? ''
              return (
                <span key={pi} className={`slot ${value ? 'filled' : ''} ${active === i && !readOnly ? 'on' : ''}`}>
                  <button type="button" disabled={readOnly} aria-label={label} aria-pressed={active === i} onClick={() => onActivate(i)}>
                    {value || `${n}: ${t('step6.pick')}`}
                  </button>
                  {value && !readOnly && <button type="button" className="slot-x" aria-label={t('step6.clear')} onClick={() => onChange(i, '')}>✕</button>}
                </span>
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

/** Переменные-«фишки» под кодом: клик подставляет переменную в выбранный пропуск. */
function VariablePicker({ columns, labels, activeNo, used, disabled, onPick }: {
  columns: string[]; labels: Record<string, string>; activeNo: number; used: string[]; disabled: boolean; onPick: (col: string) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="panel var-picker">
      <p className="small" style={{ margin: '0 0 10px' }}>
        <b>{t('step6.pickTitle', { n: activeNo })}</b> {t('step6.pickText')}
      </p>
      <div className="var-chips">
        {columns.map(col => (
          <button key={col} type="button" className={`var-chip ${used.includes(col) ? 'used' : ''}`} disabled={disabled} onClick={() => onPick(col)}>
            <code>{col}</code>{labels[col] && <span>{labels[col]}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}

function ResultChart({ title, bars, unit }: { title: string; bars: [string, number][]; unit?: string }) {
  return (
    <div className="hbars" role="img" aria-label={title}>
      {bars.map(([label, v]) => (
        <div className="hb" key={label}><span>{label}</span><div className="hbt"><i style={{ width: `${v}%` }} /></div>
          <b>{String(v).replace('.', ',')}{unit ? ` ${unit}` : '%'}</b></div>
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
      {/* в шаблоне переменные — «фишки» под кодом; список здесь нужен только тем, кто пишет код сам */}
      {!template && (
        <div className="cols-list">
          {columns.map(c => <div key={c}><code>{c}</code><span className="muted small">{labels[c] ?? ''}</span></div>)}
        </div>
      )}
    </details>
  )
}

/** Шаг 6: студент заполняет шаблон; специалист (не программист — решение автора 14.12.2026) кода не видит. */
export function Step6Code() {
  const { level } = useCaseSession()
  // v0.38.0 (решение автора 14.12.2026): студенты тоже не программисты — у всех «Выполнить анализ» и готовый результат.
  // Шаблон с пропусками (Step6Template) оставлен в коде: вернуть — CODE_IN_CASE = true в StepScorers.
  return writesCode(level) ? <Step6Template /> : <Step6Ready />
}

/**
 * Специалист: одна кнопка «Выполнить анализ» → стандартный вывод R по данным кейса (с подписями: тест, статистика,
 * df, p-value). Это эталонный вывод, снятый настоящим запуском WebR; загружать R/Python в браузер не нужно —
 * мгновенно и на телефоне. Баллы — как за верный запуск.
 */
function Step6Ready() {
  const { t } = useTranslation()
  const { research } = useServices()
  const { def, progress: c, patch, go } = useCaseSession()
  const [running, setRunning] = useState(-1)
  const run = async () => {
    patch(p => ({ runs: p.runs + 1, codeErr: '', ran: false, lang: 'R', blanks: [...def.code.blankAnswers] }))
    for (let i = 0; i < 3; i++) { setRunning(i); await new Promise(r => setTimeout(r, 450)) }
    setRunning(-1)
    research.track('code_run', { lang: 'R', ok: true, kind: 'ok', ready: true })
    patch({ ran: true, out: def.code.outputs.R, simulated: false })
  }
  return (
    <>
      <h2>{t('step6.titlePost')}</h2>
      <p>{t('step6.introPost')}</p>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary" disabled={running >= 0} onClick={run}>▶ {t('step6.runPost')}</button>
      </div>
      {running >= 0 && (
        <div className="stages">
          {(t('step6.stages', { returnObjects: true }) as string[]).map((s, i) => <div key={s} className={i < running ? 'ok' : i === running ? 'on' : 'wait'}>{s}</div>)}
        </div>
      )}
      {c.ran && (
        <>
          <div className="out">{def.code.outputs.R}</div>
          <ResultChart {...def.code.chart} />
        </>
      )}
      <StepFooter canNext={c.ran} why={t('step6.whyPost')} onNext={() => go(7)} />
    </>
  )
}

function Step6Template() {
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

  // пропуски, которые заполняются кликом по переменной; active — выбранный пропуск
  // порядок пропусков — как они идут в коде слева направо (в Python [1] может стоять раньше [0])
  const order = [...def.code.templates[c.lang].join('\n').matchAll(/\[(\d)\]/g)].map(m => Number(m[1]))
  const pickable = order.filter(i => columns.includes(def.code.blankAnswers[i]))
  const firstEmpty = (blanks: string[]) => pickable.find(i => !blanks[i]) ?? pickable[0] ?? 0
  const [active, setActive] = useState(() => firstEmpty(c.blanks))
  // сменили R ↔ Python — порядок пропусков другой, начинаем с первого пустого
  useEffect(() => { setActive(firstEmpty(c.blanks)) }, [c.lang])   // eslint-disable-line react-hooks/exhaustive-deps
  const setBlank = (i: number, v: string) => {
    setFailOut('')
    patch(p => { const b = [...p.blanks]; b[i] = v; return { blanks: b } })
    if (!v) setActive(i)
  }
  const pick = (col: string) => {
    const next = [...c.blanks]; next[active] = col
    setBlank(active, col)
    // дальше — следующий пустой пропуск
    const pos = pickable.indexOf(active)
    const after = pickable.slice(pos + 1).find(i => !next[i]) ?? pickable.find(i => !next[i])
    if (after !== undefined) setActive(after)
  }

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
        : <>
            <TemplateEditor lines={def.code.templates[c.lang]} blanks={c.blanks} readOnly={c.shown} columns={columns} answers={def.code.blankAnswers} order={order}
              active={active} onActivate={setActive} onChange={setBlank} />
            {!c.shown && pickable.length > 0 && (
              <VariablePicker columns={columns} labels={labels} activeNo={order.indexOf(active) + 1} used={c.blanks} disabled={running >= 0} onPick={pick} />
            )}
          </>}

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
