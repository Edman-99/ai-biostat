import { useMemo, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { ChatMessage } from '@/api/TutorApi'
import { useAppState, useServices } from '@/app/ServicesContext'
import { useLang } from '@/core/i18n'
import { decodeCsv, parseCsv, toEngineCsv, type Dataset } from '@/domain/analysis/Dataset'
import { describe, type Summary } from '@/domain/analysis/Descriptives'
import {
  checkChoice, defaultEvent, levelsOf, METHOD_GROUPS, methodByKey, METHODS, numericChecker, storedNumberChecker,
  type CodePair, type Vars,
} from '@/domain/analysis/Methods'
import { chartFor, type ChartSpec } from '@/domain/analysis/ChartData'
import { conclude, concludeDescribe, splitFacts, withFacts } from '@/domain/analysis/Conclusion'
import { article, articleDescribe } from '@/domain/analysis/Article'
import { RUN_TIMEOUT_MS, shortError } from '@/domain/code/BrowserCodeRunner'
import type { CodeLang } from '@/domain/progress/types'
import { CopyContext, TUTOR_URL } from '@/screens/player/TutorPanel'
import { PageHead } from '@/ui/AppShell'
import { Chart } from '@/ui/Charts'
import { chartPng, copyChart, downloadBlob, exportChart } from '@/ui/ChartExport'
import { chartDocx, officeModel } from '@/domain/analysis/OfficeChart'
import { Note } from '@/ui/common'
import { AUTHOR_GPT, TutorChat, useTutorStatus } from '@/ui/TutorChat'
import { AnalysisReport, printAnalysisReport } from './AnalysisReport'
import { LearnerShell } from './LearnerShell'

const MAX_FILE_BYTES = 5 * 1024 * 1024

type Tab = 'results' | 'python' | 'r'

function useNumberFormat() {
  const lang = useLang()
  return useMemo(() => {
    const nf = new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ru-RU', { maximumFractionDigits: 2 })
    return (x: number) => (Number.isFinite(x) ? nf.format(x) : '—')
  }, [lang])
}

function SummaryView({ s, column }: { s: Summary; column: string }) {
  const { t } = useTranslation()
  const f = useNumberFormat()
  if (s.kind === 'numeric') {
    const cells: [string, string][] = [
      ['n', String(s.n)], [t('analysis.stat.missing'), String(s.missing)],
      [t('analysis.stat.mean'), f(s.mean)], [t('analysis.stat.sd'), f(s.sd)],
      [t('analysis.stat.median'), f(s.median)], [t('analysis.stat.iqr'), `${f(s.q1)} – ${f(s.q3)}`],
      [t('analysis.stat.min'), f(s.min)], [t('analysis.stat.max'), f(s.max)],
    ]
    return (
      <>
        <p className="eyebrow">{t('analysis.numericTitle', { col: column })}</p>
        <div className="stat-cards">{cells.map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
        <p className="small muted" style={{ marginTop: 16 }}>{t('analysis.numericHint')}</p>
      </>
    )
  }
  return (
    <>
      <p className="eyebrow">{t('analysis.categoricalTitle', { col: column })}</p>
      <div className="tbl">
        <table>
          <thead><tr><th>{t('analysis.value')}</th><th>n</th><th>%</th></tr></thead>
          <tbody>
            {s.levels.slice(0, 30).map(l => <tr key={l.value}><td>{l.value}</td><td className="num">{l.n}</td><td className="num">{f(l.pct)}</td></tr>)}
          </tbody>
        </table>
      </div>
      <p className="small muted" style={{ marginTop: 10 }}>
        {t('analysis.catFooter', { n: s.n, missing: s.missing })}{s.levels.length > 30 ? ` ${t('analysis.moreLevels', { n: s.levels.length })}` : ''}
      </p>
      <p className="small muted">{t('analysis.categoricalHint')}</p>
    </>
  )
}

/** v0.45.1: копировать график / PNG / SVG — специалистам и преподавателям. */
function ChartTools({ figure, method, spec }: { figure: RefObject<HTMLDivElement | null>; method: string; spec: ChartSpec }) {
  const { t } = useTranslation()
  const lang = useLang()
  const { research } = useServices()
  const [msg, setMsg] = useState('')
  const get = () => { const f = figure.current?.querySelector<HTMLElement>('figure.chart-fig'); return f ? exportChart(f) : null }
  const word = () => {
    research.trackSection('analysis_chart', { method, kind: 'docx' })
    try {
      const title = figure.current?.querySelector('figcaption')?.textContent?.trim() ?? ''
      const bytes = chartDocx(officeModel(spec, title, t, lang), t('analysis.word.note'))
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), `chart_${method}.docx`)
      setMsg(t('analysis.word.done'))
    } catch { setMsg(t('analysis.chartExport.fail')) }
  }
  const act = async (kind: 'copy' | 'png' | 'svg') => {
    const c = get()
    if (!c) return
    research.trackSection('analysis_chart', { method, kind })
    try {
      if (kind === 'copy') setMsg(t(await copyChart(c) ? 'analysis.chartExport.copied' : 'analysis.chartExport.copyFail'))
      else if (kind === 'png') { downloadBlob(await chartPng(c), `chart_${method}.png`); setMsg('') }
      else { downloadBlob(new Blob([c.svg], { type: 'image/svg+xml' }), `chart_${method}.svg`); setMsg('') }
    } catch { setMsg(t('analysis.chartExport.fail')) }
  }
  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '-4px 0 14px' }}>
      <button className="btn primary" onClick={word} title={t('analysis.word.hint')}>⬇ {t('analysis.word.button')}</button>
      <button className="btn" onClick={() => act('copy')}>📋 {t('analysis.chartExport.copy')}</button>
      <button className="btn" onClick={() => act('png')} title={t('analysis.chartExport.pngHint')}>⬇ PNG</button>
      <button className="btn" onClick={() => act('svg')} title={t('analysis.chartExport.svgHint')}>⬇ SVG</button>
      {msg && <span className="small muted" role="status">{msg}</span>}
    </div>
  )
}

/** v0.46.0: «Для статьи и отчета» — предложение для раздела «Результаты» + копирование. */
function ArticleBox({ text }: { text: string }) {
  const { t } = useTranslation()
  const [done, setDone] = useState(false)
  const copy = async () => { try { await navigator.clipboard.writeText(text); setDone(true) } catch { setDone(false) } }
  return (
    <div className="an-concl an-article">
      <b>{t('analysis.art.title')}</b>
      <p style={{ margin: '6px 0' }}>{text}</p>
      <p className="small muted">{t('analysis.art.hint')}</p>
      <div className="row" style={{ gap: 8, alignItems: 'center', marginTop: 8 }}>
        <button className="btn" onClick={copy}>📋 {t('analysis.art.copy')}</button>
        {done && <span className="small muted" role="status">{t('analysis.art.copied')}</span>}
      </div>
    </div>
  )
}

/** v0.45.1: вывод словами — в буфер обмена (для Word). */
function CopyConclusion({ lines }: { lines: string[] }) {
  const { t } = useTranslation()
  const [done, setDone] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(lines.join('\n')); setDone(true) } catch { setDone(false) }
  }
  return (
    <div className="row" style={{ gap: 8, alignItems: 'center', marginTop: 8 }}>
      <button className="btn" onClick={copy}>📋 {t('analysis.chartExport.copyConcl')}</button>
      {done && <span className="small muted" role="status">{t('analysis.chartExport.conclCopied')}</span>}
    </div>
  )
}

export function AnalysisScreen() {
  const { t } = useTranslation()
  const { research, engines } = useServices()
  const { me } = useAppState()
  // v0.45.0: отчет PDF — специалистам и преподавателям (у студентов печать закрыта защитой от скриншотов)
  const canReport = !!me && me.role !== 'student'
  const lang = useLang()
  const status = useTutorStatus()
  const [ds, setDs] = useState<Dataset | null>(null)
  const [error, setError] = useState('')
  const [methodKey, setMethodKey] = useState('describe')
  const [cols, setCols] = useState<Record<string, string | string[]>>({})
  const [events, setEvents] = useState<Record<string, string>>({})
  const [runLang, setRunLang] = useState<CodeLang>('Python')
  const [busy, setBusy] = useState<'' | 'loading' | 'running'>('')
  const [result, setResult] = useState<{ method: string; summary?: { column: string; s: Summary }; chart?: ChartSpec | null; output?: string; error?: string; code: CodePair; conclusion?: string[]; article?: string } | null>(null)
  const [tab, setTab] = useState<Tab>('results')
  const [chat, setChat] = useState<ChatMessage[]>([])
  const figure = useRef<HTMLDivElement>(null)

  const method = methodByKey(methodKey)!
  const isNum = useMemo(() => (ds ? numericChecker(ds) : () => false), [ds])
  const isStoredNumber = useMemo(() => (ds ? storedNumberChecker(ds) : () => false), [ds])

  const load = (d: Dataset) => { setDs(d); setError(''); setResult(null); setCols({}); setEvents({}) }
  const onFile = (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_FILE_BYTES) { setError(t('analysis.tooBig')); return }
    const reader = new FileReader()
    reader.onload = () => {
      try { load(parseCsv(decodeCsv(reader.result as ArrayBuffer), file.name)) } catch { setDs(null); setError(t('analysis.readError')) }
    }
    reader.readAsArrayBuffer(file)
  }

  const setCol = (role: string, col: string) => {
    setCols(c => ({ ...c, [role]: col }))
    if (ds && col) setEvents(e => ({ ...e, [role]: defaultEvent(levelsOf(ds, col)) }))
  }
  const toggleMulti = (role: string, col: string, on: boolean) =>
    setCols(c => { const cur = ([] as string[]).concat(c[role] ?? []); return { ...c, [role]: on ? [...cur, col] : cur.filter(x => x !== col) } })

  const vars: Vars = { cols, event: events, isNum, isStoredNumber }
  const problem = ds ? checkChoice(method, ds, vars) : null
  const label = (role: string) => t(`analysis.m.${methodKey}.roles.${role}`)

  const run = async () => {
    if (!ds || problem) return
    const code = method.build(vars)
    setTab('results')
    research.trackSection('analysis_run', { method: methodKey, lang: runLang })
    // график строит браузер сразу; R/Python считают остальное
    const chart = chartFor(methodKey, ds, cols, isNum, events)
    if (methodKey === 'describe') {
      const column = String(cols.y)
      setResult({ method: methodKey, summary: { column, s: describe(ds, column, !isNum(column)) }, chart, code,
        conclusion: concludeDescribe(ds, column, isNum(column), t, lang), article: articleDescribe(methodKey, ds, cols, isNum, t, lang) })
      return
    }
    if (method.chartOnly) { setResult({ method: methodKey, chart, code, article: articleDescribe(methodKey, ds, cols, isNum, t, lang) }); return }
    setResult({ method: methodKey, chart, code })
    const engine = engines[runLang]
    try {
      if (!engine.loaded) { setBusy('loading'); await engine.load() }
    } catch { setBusy(''); setResult({ method: methodKey, chart, error: t('analysis.engineFail'), code }); return }
    setBusy('running')
    const full = withFacts(methodKey, code, vars)
    const res = await engine.run(runLang === 'R' ? full.r : full.python, [{ name: 'data.csv', content: toEngineCsv(ds) }], RUN_TIMEOUT_MS)
    setBusy('')
    const { output, facts } = splitFacts(res.output)
    setResult(res.ok
      ? { method: methodKey, chart, output, code, conclusion: conclude(methodKey, facts, ds, vars, t, lang), article: article(methodKey, facts, ds, vars, t, lang) }
      : { method: methodKey, chart, output, error: t('analysis.runError', { err: shortError(res.error ?? (res.timeout ? 'timeout' : '')) }), code })
  }

  const usedVars = method.roles.map(r => `${label(r.key)}: ${([] as string[]).concat(cols[r.key] ?? []).join(', ') || '—'}`).join('; ')
  const shown = result && methodByKey(result.method)

  return (
    <LearnerShell>
      <PageHead eyebrow={t('analysis.eyebrow')} title={t('analysis.title')} lead={t('analysis.lead')}
        aside={<span className="pill">{t('analysis.mode')}</span>} />
      <div className="analysis-grid">
        <div className="panel">
          <h3>{t('analysis.step1')}</h3>
          <Note kind="warn" style={{ marginTop: 0 }}>{t('analysis.privacy')}</Note>
          <label className="upload-box">
            <input type="file" accept=".csv,text/csv,.txt" onChange={e => { onFile(e.target.files?.[0]); e.target.value = '' }} />
            <span>{t('analysis.upload')}</span>
            <small>{t('analysis.uploadHint')}</small>
          </label>
          <div className="dataset-status">
            {error ? <span style={{ color: 'var(--bad)' }}>{error}</span>
              : ds ? t('analysis.loaded', { name: ds.name, rows: ds.rows.length, cols: ds.columns.length })
                : t('analysis.noData')}
          </div>

          <h3 style={{ marginTop: 20 }}>{t('analysis.step2m')}</h3>
          <select className="t" value={methodKey} aria-label={t('analysis.step2m')}
            onChange={e => { setMethodKey(e.target.value); setCols({}); setEvents({}) }}>
            {METHOD_GROUPS.map(g => (
              <optgroup key={g} label={t(`analysis.group.${g}`)}>
                {METHODS.filter(m => m.group === g).map(m => <option key={m.key} value={m.key}>{t(`analysis.m.${m.key}.name`)}</option>)}
              </optgroup>
            ))}
          </select>
          <p className="small" style={{ margin: '8px 0 0' }}><b>{t('analysis.when')}:</b> {t(`analysis.m.${methodKey}.when`)}</p>

          <h3 style={{ marginTop: 20 }}>{t('analysis.step3')}</h3>
          {method.roles.map(role => (
            <div key={role.key} className="an-role">
              <label className="small"><b>{label(role.key)}</b></label>
              {role.multi ? (
                <div className="an-multi">
                  <span className="small muted">{t('analysis.multiHint')}</span>
                  {(ds?.columns ?? []).map(c => (
                    <label key={c} className="row small" style={{ gap: 6 }}>
                      <input type="checkbox" disabled={!ds} checked={([] as string[]).concat(cols[role.key] ?? []).includes(c)}
                        onChange={e => toggleMulti(role.key, c, e.target.checked)} /> <code>{c}</code>
                    </label>
                  ))}
                </div>
              ) : (
                <select className="t" disabled={!ds} value={String(cols[role.key] ?? '')} onChange={e => setCol(role.key, e.target.value)}>
                  <option value="">{t('analysis.chooseCol')}</option>
                  {(ds?.columns ?? []).map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              )}
              {role.kind === 'bin' && ds && typeof cols[role.key] === 'string' && cols[role.key] && levelsOf(ds, String(cols[role.key])).length === 2 && (
                <label className="small an-event">{t('analysis.event', { col: cols[role.key] })}
                  <select className="t" value={events[role.key] ?? ''} onChange={e => setEvents(ev => ({ ...ev, [role.key]: e.target.value }))}>
                    {levelsOf(ds, String(cols[role.key])).map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
              )}
            </div>
          ))}
          {ds && problem && problem.key !== 'choose' && <Note kind="warn">{t(`analysis.problem.${problem.key}`, problem.params)}</Note>}

          <h3 style={{ marginTop: 20 }}>{t('analysis.step4')}</h3>
          {methodKey !== 'describe' && !method.chartOnly && (
            <div className="seg" role="group" style={{ marginBottom: 10 }}>
              {(['Python', 'R'] as CodeLang[]).map(l => <button key={l} aria-pressed={runLang === l} onClick={() => setRunLang(l)}>{l}</button>)}
            </div>
          )}
          <button className="btn primary" style={{ width: '100%' }} disabled={!ds || !!problem || !!busy} onClick={run}>
            {busy ? t('analysis.running') : method.chartOnly ? `${t('analysis.drawChart')} →` : methodKey === 'describe' ? `${t('analysis.run')} →` : t('analysis.runEngine', { lang: runLang })}
          </button>
          {busy === 'loading' && <Note>{t(runLang === 'R' ? 'step6.loadingR' : 'step6.loadingPython')}</Note>}
        </div>

        <div className="panel analysis-out">
          <div className="seg" role="tablist">
            {(['results', 'python', 'r'] as Tab[]).map(k => (
              <button key={k} role="tab" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t(`analysis.tab.${k}`)}</button>
            ))}
          </div>
          <div style={{ marginTop: 16 }}>
            {!result && <div className="empty-state">{t('analysis.outputEmpty')}</div>}
            {result && shown && tab === 'results' && (
              <>
                <p className="eyebrow">{t(`analysis.m.${result.method}.name`)}</p>
                {result.summary && <SummaryView s={result.summary.s} column={result.summary.column} />}
                {result.chart && <div ref={figure}><Chart spec={result.chart} /></div>}
                {result.chart && canReport && <ChartTools figure={figure} method={result.method} spec={result.chart} />}
                {result.error && <Note kind="bad">{result.error}</Note>}
                {result.output !== undefined && result.output !== '' && <pre className="out" style={{ marginTop: 0 }}>{result.output}</pre>}
                {!!result.conclusion?.length && (
                  <div className="an-concl">
                    <b>{t('analysis.concl.title')}</b>
                    <ul>{result.conclusion.map(x => <li key={x}>{x}</li>)}</ul>
                    <p className="small muted">{t('analysis.concl.auto')}</p>
                    {canReport && <CopyConclusion lines={result.conclusion} />}
                  </div>
                )}
                {canReport && result.article && <ArticleBox text={result.article} />}
                {!result.summary && <p className="small"><b>{t('analysis.read')}:</b> {t(`analysis.m.${result.method}.read`)}</p>}
                {busy === 'running' && <p className="small muted">{t('analysis.running')}</p>}
                {canReport && ds && !busy && !result.error && (
                  <div className="row" style={{ flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 12 }}>
                    <button className="btn" onClick={() => { research.trackSection('analysis_report', { method: result.method }); printAnalysisReport() }}>
                      📄 {t('analysis.report.button')}
                    </button>
                    <span className="small muted">{t('analysis.report.hint')}</span>
                  </div>
                )}
              </>
            )}
            {result && tab !== 'results' && (
              <>
                <pre className="out" style={{ marginTop: 0 }}>{tab === 'python' ? result.code.python : result.code.r}</pre>
                <p className="small muted">{t('analysis.codeHint')}</p>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="panel an-tutor">
        <h3 style={{ marginTop: 0 }}>{t('analysis.tutorTitle')}</h3>
        <p className="small muted">{t('analysis.tutorLead')}</p>
        {/* v0.32.3: авторский GPT — основной, над чатом; встроенный чат — второй */}
        {(AUTHOR_GPT || (status !== null && !status.enabled)) && <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 12, alignItems: 'center' }}>
          {status?.enabled && <b className="small">{t('tutor.firstTitle')}</b>}
          <CopyContext label={t('analysis.copyContext')} text={`${t('analysis.tutorContext', { method: t(`analysis.m.${methodKey}.name`), vars: usedVars })} ${ds ? `Файл ${ds.name}, ${ds.rows.length} строк. Столбцы: ${ds.columns.join(', ')}.` : ''}${result ? ` Результат: ${result.output ?? ''}` : ''}`} />
          <a className="btn primary" href={TUTOR_URL} target="_blank" rel="noopener" onClick={() => research.trackSection('tutor_open')}>{t('tutor.open')}</a>
        </div>}
        {status?.enabled ? (
          <div className="tutor-page-chat">
            {<b className="small tutor-second" style={{ padding: '14px 16px 0' }}>{t(AUTHOR_GPT ? 'tutor.secondTitle' : 'tutor.mainTitle')}</b>}
            <TutorChat caseId={null} step={null} messages={chat} onChange={setChat} initialLeft={status.left}
              quick={t('analysis.tutorQuick', { returnObjects: true }) as string[]}
              context={`${t('analysis.tutorContext', { method: t(`analysis.m.${methodKey}.name`), vars: usedVars })} ${ds ? `Данные студента уже загружены в браузер (файл ${ds.name}, ${ds.rows.length} строк). Столбцы: ${ds.columns.join(', ')}. Файл присылать не нужно — объясняй по названиям столбцов. Код R/Python для выбранного метода сайт генерирует сам (вкладки R и Python).` : 'Данные еще не выбраны.'}`}
              onSent={() => research.trackSection('tutor_open')} />
          </div>
        ) : null}
      </div>

      {canReport && ds && result && (
        <AnalysisReport data={{ method: result.method, fileName: ds.name, rows: ds.rows.length, columns: ds.columns.length,
          vars: usedVars, summary: result.summary, chart: result.chart, output: result.output, conclusion: result.conclusion, article: result.article, code: result.code }} />
      )}

      <div className="flow-strip">
        <p className="eyebrow">{t('analysis.flowTitle')}</p>
        <div>{(t('analysis.flow', { returnObjects: true }) as string[]).map((s, i) => (
          <span key={s} className="flow-item">{i > 0 && <b aria-hidden="true">→</b>}<span>{s}</span></span>
        ))}</div>
      </div>
    </LearnerShell>
  )
}
