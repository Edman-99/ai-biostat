import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useServices } from '@/app/ServicesContext'
import { AI_CHECK_SECTION } from '@/app/AppStore'
import type { AnalyticsData } from '@/api/types'
import { BLOCK_KEY } from '@/domain/diagnostic/Diagnostic'
import { Note } from '@/ui/common'
import { downloadCsv } from '@/core/download'
import { gainCsv, gainSummary, pairedRows, TOTAL } from '@/domain/analytics/Gain'

const show = (v: number | null, unit = '%') => (v === null ? '—' : `${v}${unit}`)

/** Сводка по группе: только обобщённые показатели, без рейтинга студентов. */
export function AnalyticsTab() {
  const { t } = useTranslation()
  const { teacher, analytics } = useServices()
  const [raw, setData] = useState<AnalyticsData | null>(null)
  const [onlyConsented, setOnlyConsented] = useState(false)
  const [error, setError] = useState('')
  const [group, setGroup] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let alive = true
    setData(null)
    teacher.analytics()
      .then(d => { if (alive) { setData(d); setError('') } })
      .catch(e => { if (alive) setError((e as Error).message) })
    return () => { alive = false }
  }, [teacher, version])

  // по умолчанию — все студенты (учебный процесс); для исследования — только давшие согласие
  const consented = useMemo(() => (raw ? { ...raw, people: raw.people.filter(p => p.agreed === 1) } : null), [raw])
  const data = onlyConsented ? consented : raw

  const groups = useMemo(() => (data ? analytics.groups(data) : []), [data, analytics])
  const rep = useMemo(() => (data ? analytics.report(data, group || null) : null), [data, analytics, group])
  const consent = useMemo(() => {
    const rows = (data?.consent ?? []).filter(c => !group || c.grp === group)
    return { yes: rows.filter(c => c.agreed === 1).length, no: rows.filter(c => c.agreed === 0).length, none: rows.filter(c => c.agreed == null).length }
  }, [data, group])
  const paired = useMemo(() => (data ? pairedRows(data, group || null) : []), [data, group])
  const pairedConsented = useMemo(() => (consented ? pairedRows(consented, group || null) : []), [consented, group])
  const gains = useMemo(() => gainSummary(paired), [paired])
  const blockName = (k: string) => (k === TOTAL ? t('analytics.gain.total') : t(`blocks.${BLOCK_KEY[k]}`))
  const fmt = (v: number | null) => (v === null ? '—' : v.toFixed(2).replace('.', ','))
  const downloadGain = () => {
    const { header, body } = gainCsv(pairedConsented)
    downloadCsv(`pre_post_gain${group ? '_' + group : ''}.csv`, header, body)
  }

  return (
    <>
      <div className="spread">
        <div>
          <p className="eyebrow">{t('analytics.eyebrow')}</p>
          <h1 className="serif">{t('analytics.title')}</h1>
          <p className="muted">{t('analytics.lead')}</p>
        </div>
        <div className="row">
          <select className="t" style={{ width: 'auto', minWidth: 180 }} value={group} onChange={e => setGroup(e.target.value)} aria-label={t('analytics.group')}>
            <option value="">{t('analytics.allGroups')}</option>
            {groups.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
          <select className="t" style={{ width: 'auto' }} value={onlyConsented ? '1' : ''} onChange={e => setOnlyConsented(e.target.value === '1')} aria-label={t('analytics.who')}>
            <option value="">{t('analytics.whoAll')}</option>
            <option value="1">{t('analytics.whoConsented')}</option>
          </select>
          <button className="btn" onClick={() => setVersion(v => v + 1)}>{t('common.refresh')}</button>
        </div>
      </div>
      {error && <Note kind="bad">{error}</Note>}
      {!rep && !error && <p className="muted">{t('common.loading')}</p>}
      {rep && (
        <>
          {groups.includes('ТЕСТ') && !group && <Note kind="warn">{t('analytics.testGroup')}</Note>}
          <Note>{t('analytics.consentNote', consent)}</Note>
          <div className="metric-row teacher-metrics" style={AI_CHECK_SECTION ? undefined : { gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))' }}>
            <article className="metric"><small>{t('analytics.participants')}</small><b>{rep.participants}</b>
              <p className="small muted">{t('analytics.active7', { n: rep.active7 })}</p></article>
            <article className="metric"><small>{t('analytics.avgScore')}</small><b>{show(rep.avgScore, '')}{rep.avgScore !== null && <span>{t('progress.of100')}</span>}</b>
              <p className="small muted">{t('analytics.avgScoreNote')}</p></article>
            <article className="metric"><small>{t('analytics.completed')}</small><b>{rep.completed}</b>
              <p className="small muted">{t('analytics.started', { n: rep.started })}</p></article>
            {AI_CHECK_SECTION && <article className="metric"><small>{t('analytics.trainer')}</small><b>{show(rep.trainerPct)}</b>
              <p className="small muted">{t('analytics.trainerUsers', { n: rep.trainerUsers })}</p></article>}
          </div>

          <div className="teacher-grid">
            <div className="panel">
              <h2>{t('analytics.stepsTitle')}</h2>
              {rep.steps.length === 0 ? <p className="muted">{t('analytics.noCompleted')}</p> : (
                <div className="topic-list">
                  {rep.steps.map(s => (
                    <div key={s.key}><span>{t(`score.${s.key}`)}</span><i><b style={{ width: `${s.pct}%` }} /></i><strong>{s.pct}%</strong></div>
                  ))}
                </div>
              )}
            </div>
            <div className="panel attention">
              <p className="eyebrow">{t('analytics.attentionEyebrow')}</p>
              <h2>{t('analytics.attentionTitle')}</h2>
              {rep.weakest.length === 0
                ? <p className="muted">{rep.steps.length ? t('analytics.noWeak') : t('analytics.noCompleted')}</p>
                : <ol>{rep.weakest.map((s, i) => (
                    <li key={s.key}><span>{String(i + 1).padStart(2, '0')}</span>
                      <p><b>{t(`score.${s.key}`)} — {s.pct}%</b>{t(`analytics.advice.${s.key}`)}</p></li>
                  ))}</ol>}
            </div>
          </div>

          <div className="panel" style={{ marginTop: 18 }}>
            <h2>{t('analytics.compTitle')}</h2>
            <p className="small muted">{t('analytics.compLead', { n: rep.diagnosticsDone })}{rep.exitDone > 0 ? ` ${t('analytics.compExit', { n: rep.exitDone })}` : ''}</p>
            <div className="dual-bars">
              {rep.competencies.map(c => (
                <div key={c.block}>
                  <span>{t(`blocks.${BLOCK_KEY[c.block]}`)}</span>
                  <i><b style={{ width: `${c.entry ?? 0}%` }} /><em style={{ width: `${(rep.exitDone ? c.exit : c.cases) ?? 0}%` }} /></i>
                  <strong>{show(c.entry)} → {show(rep.exitDone ? c.exit : c.cases)}</strong>
                </div>
              ))}
            </div>
            <div className="legend"><span><i className="l-entry" />{t('progress.legendEntry')}</span><span><i className="l-now" />{t(rep.exitDone ? 'progress.legendExit' : 'progress.legendCases')}</span></div>
          </div>
          <div className="panel" style={{ marginTop: 18 }}>
            <div className="spread">
              <h2 style={{ margin: 0 }}>{t('analytics.gain.title')}</h2>
              {pairedConsented.length > 0 && <button className="btn small" onClick={downloadGain}>⤓ {t('analytics.gain.download')}</button>}
            </div>
            <p className="small muted">{t('analytics.gain.lead')}</p>
            {paired.length === 0 ? <p className="muted">{t('analytics.gain.none')}</p> : (
              <div className="tbl"><table>
                <thead><tr>
                  <th>{t('analytics.gain.block')}</th><th>{t('analytics.gain.n')}</th><th>{t('analytics.gain.pre')}</th>
                  <th>{t('analytics.gain.post')}</th><th>{t('analytics.gain.gClass')}</th><th>{t('analytics.gain.gMean')}</th>
                </tr></thead>
                <tbody>{gains.map(g => (
                  <tr key={g.key} style={g.key === TOTAL ? { fontWeight: 600 } : undefined}>
                    <td>{blockName(g.key)}</td><td className="num">{g.n}</td>
                    <td className="num">{show(g.pre)}</td><td className="num">{show(g.post)}</td>
                    <td className="num">{fmt(g.gClass)}</td><td className="num">{fmt(g.gMean)}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
            <p className="small muted" style={{ marginTop: 10 }}>{t('analytics.gain.note')}</p>
          </div>
          <p className="small muted" style={{ marginTop: 14 }}>{t('analytics.footer')}</p>
        </>
      )}
    </>
  )
}
