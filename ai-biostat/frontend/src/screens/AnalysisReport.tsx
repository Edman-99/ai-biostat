import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useAppState } from '@/app/ServicesContext'
import type { ChartSpec } from '@/domain/analysis/ChartData'
import type { Summary } from '@/domain/analysis/Descriptives'
import type { CodePair } from '@/domain/analysis/Methods'
import { Chart } from '@/ui/Charts'

export interface AnalysisReportData {
  method: string
  fileName: string
  rows: number
  columns: number
  vars: string
  summary?: { column: string; s: Summary }
  chart?: ChartSpec | null
  output?: string
  conclusion?: string[]
  article?: string
  code: CodePair
}

/**
 * Отчёт раздела «Анализ R / Python» для «Сохранить как PDF» (v0.45.0, только специалисты и преподаватели).
 * Как CaseReport: на экране скрыт, при печати (html.printing-report) печатается только он.
 */
export function AnalysisReport({ data }: { data: AnalysisReportData }) {
  const { t } = useTranslation()
  const { me } = useAppState()
  const s = data.summary?.s
  const fmt = (x: number) => (Number.isFinite(x) ? String(Math.round(x * 100) / 100) : '—')
  return createPortal(
    <div className="report-print" aria-hidden="true">
      <header className="r-head">
        <div><b>AI-Biostat</b> · {t('analysis.report.title')}</div>
        <div>{new Date().toLocaleDateString()}</div>
      </header>
      <h1>{t(`analysis.m.${data.method}.name`)}</h1>
      <p className="r-meta">
        {t('report.participant')}: <b>{me?.code}</b>
        {` · ${t('analysis.report.file', { name: data.fileName, rows: data.rows, cols: data.columns })}`}
      </p>
      <p className="r-meta"><b>{t('analysis.report.vars')}:</b> {data.vars}</p>

      <h2>{t('analysis.report.result')}</h2>
      {s?.kind === 'numeric' && (
        <table className="r-table"><tbody>
          {([['n', String(s.n)], [t('analysis.stat.missing'), String(s.missing)], [t('analysis.stat.mean'), fmt(s.mean)],
            [t('analysis.stat.sd'), fmt(s.sd)], [t('analysis.stat.median'), fmt(s.median)],
            [t('analysis.stat.iqr'), `${fmt(s.q1)} – ${fmt(s.q3)}`], [t('analysis.stat.min'), fmt(s.min)],
            [t('analysis.stat.max'), fmt(s.max)]] as [string, string][]).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}
        </tbody></table>
      )}
      {s?.kind === 'categorical' && (
        <table className="r-table"><tbody>
          <tr><td><b>{t('analysis.value')}</b></td><td><b>n</b></td><td><b>%</b></td></tr>
          {s.levels.slice(0, 30).map(l => <tr key={l.value}><td>{l.value}</td><td>{l.n}</td><td>{fmt(l.pct)}</td></tr>)}
        </tbody></table>
      )}
      {data.output ? <pre className="r-code">{data.output}</pre> : null}
      {data.chart && <div className="r-chart"><Chart spec={data.chart} /></div>}

      {!!data.conclusion?.length && (
        <>
          <h2>{t('analysis.concl.title')}</h2>
          <ul>{data.conclusion.map(x => <li key={x}>{x}</li>)}</ul>
        </>
      )}

      {data.article && (
        <>
          <h2>{t('analysis.art.title')}</h2>
          <p className="r-answer">{data.article}</p>
        </>
      )}

      <h2>{t('analysis.report.code')}</h2>
      <h3>R</h3><pre className="r-code">{data.code.r}</pre>
      <h3>Python</h3><pre className="r-code">{data.code.python}</pre>
      <p className="r-muted r-foot">{t('analysis.report.footer')}</p>
    </div>,
    document.body,
  )
}

/** Печать отчёта в светлой теме (в окне печати — «Сохранить как PDF»), потом тема возвращается. */
export function printAnalysisReport() {
  const root = document.documentElement
  const theme = root.getAttribute('data-theme')
  root.setAttribute('data-theme', 'light')
  root.classList.add('printing-report')
  const done = () => {
    root.classList.remove('printing-report')
    if (theme === null) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', theme)
    window.removeEventListener('afterprint', done)
  }
  window.addEventListener('afterprint', done)
  window.print()
}
