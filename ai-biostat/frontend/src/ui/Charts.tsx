import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { BoxStats, ChartSpec, KmCurve, Point } from '@/domain/analysis/ChartData'

/**
 * Графики модуля «Анализ R / Python» — SVG, цвета только из CSS-переменных (светлая и тёмная тема).
 * Один ряд данных — одна гамма (акцент), без легенды; подписи осей и значения — текстовыми цветами.
 * Наведение: подсказка (<title>) на каждом столбике/точке/ящике.
 */
const W = 640, H = 300, M = { l: 56, r: 16, t: 16, b: 44 }
const fmt = (x: number) => (Number.isFinite(x) ? (Math.abs(x) >= 1000 || Number.isInteger(x) ? String(Math.round(x * 100) / 100) : x.toFixed(2)).replace('.', ',') : '—')

/** «Красивые» деления оси. */
function ticks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return []
  if (min === max) return [min]
  const raw = (max - min) / count, pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(m => m * pow).find(s => s >= raw) ?? raw
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Math.round(v / step) * step)
  return out
}

function scale(d0: number, d1: number, r0: number, r1: number) {
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0)
  return (v: number) => r0 + (v - d0) * k
}

/** Ось Y с сеткой и ось X с делениями. */
function Axes({ y, yTicks, x, xTicks, xLabel, yLabel }: {
  y: (v: number) => number; yTicks: number[]; x?: (v: number) => number; xTicks?: number[]; xLabel: string; yLabel: string
}) {
  return (
    <g className="ch-axes">
      {yTicks.map(v => (
        <g key={`y${v}`}>
          <line x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} className="ch-grid" />
          <text x={M.l - 8} y={y(v)} dy="0.32em" textAnchor="end">{fmt(v)}</text>
        </g>
      ))}
      {x && xTicks?.map(v => <text key={`x${v}`} x={x(v)} y={H - M.b + 18} textAnchor="middle">{fmt(v)}</text>)}
      {/* v0.47.1: оси и засечки — график читается четко и на сайте, и в выгрузке */}
      {x && xTicks?.map(v => <line key={`xt${v}`} x1={x(v)} x2={x(v)} y1={H - M.b} y2={H - M.b + 5} className="ch-axis" />)}
      {yTicks.map(v => <line key={`yt${v}`} x1={M.l - 5} x2={M.l} y1={y(v)} y2={y(v)} className="ch-axis" />)}
      {yTicks.length > 0 && <line x1={M.l} x2={M.l} y1={Math.min(...yTicks.map(y))} y2={H - M.b} className="ch-axis" />}
      <line x1={M.l} x2={W - M.r} y1={H - M.b} y2={H - M.b} className="ch-base" />
      <text className="ch-label" x={(M.l + W - M.r) / 2} y={H - 6} textAnchor="middle">{xLabel}</text>
      <text className="ch-label" transform={`translate(14 ${(M.t + H - M.b) / 2}) rotate(-90)`} textAnchor="middle">{yLabel}</text>
    </g>
  )
}

/** Столбик с закруглённым верхом, основание — на оси. */
const barPath = (x: number, y: number, w: number, h: number, r = 4) => {
  const rr = Math.min(r, w / 2, h)
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

function Histogram({ spec }: { spec: Extract<ChartSpec, { kind: 'histogram' }> }) {
  const { t } = useTranslation()
  const bins = spec.bins
  if (!bins.length) return null
  const maxN = Math.max(...bins.map(b => b.n))
  const x = scale(bins[0].from, bins[bins.length - 1].to, M.l, W - M.r)
  const y = scale(0, maxN, H - M.b, M.t)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={t('analysis.chart.histogram', { col: spec.column })}>
      <Axes y={y} yTicks={ticks(0, maxN)} x={x} xTicks={ticks(bins[0].from, bins[bins.length - 1].to, 6)} xLabel={spec.column} yLabel={t('analysis.chart.count')} />
      {bins.map(b => {
        const x0 = x(b.from) + 1, w = Math.max(1, x(b.to) - x(b.from) - 2), top = y(b.n)
        return b.n > 0 && (
          <path key={b.from} className="ch-mark" d={barPath(x0, top, w, H - M.b - top)}>
            <title>{`${fmt(b.from)} – ${fmt(b.to)}: n = ${b.n}`}</title>
          </path>
        )
      })}
    </svg>
  )
}

function Bars({ spec }: { spec: Extract<ChartSpec, { kind: 'bar' }> }) {
  const { t } = useTranslation()
  const rowH = 30, h = spec.bars.length * rowH + 16, labelW = 150, maxN = Math.max(1, ...spec.bars.map(b => b.n))
  const x = scale(0, maxN, labelW, W - 90)
  return (
    <svg viewBox={`0 0 ${W} ${h}`} className="chart" role="img" aria-label={t('analysis.chart.bar', { col: spec.column })}>
      {spec.bars.map((b, i) => {
        const y0 = 8 + i * rowH, w = Math.max(2, x(b.n) - labelW)
        return (
          <g key={b.label}>
            <text x={labelW - 8} y={y0 + rowH / 2 - 2} dy="0.32em" textAnchor="end">{b.label.length > 20 ? `${b.label.slice(0, 19)}…` : b.label}</text>
            <path className="ch-mark" d={`M${labelW},${y0 + 3}H${labelW + w - 4}Q${labelW + w},${y0 + 3} ${labelW + w},${y0 + 7}V${y0 + rowH - 11}Q${labelW + w},${y0 + rowH - 7} ${labelW + w - 4},${y0 + rowH - 7}H${labelW}Z`}>
              <title>{`${b.label}: n = ${b.n} (${fmt(b.pct)}%)`}</title>
            </path>
            <text x={labelW + w + 6} y={y0 + rowH / 2 - 2} dy="0.32em">{`${b.n} · ${fmt(b.pct)}%`}</text>
          </g>
        )
      })}
    </svg>
  )
}

/** «Столбики 100%» по группам; легенда — внутри SVG (уходит и в выгрузку). */
function Stack({ spec, aria }: { spec: Extract<ChartSpec, { kind: 'stack' }>; aria: string }) {
  const rowH = 34, labelW = 150, right = W - 70, top = 8
  const axisY = top + spec.rows.length * rowH + 8
  const legendY = axisY + 24
  const h = legendY + 22
  const x = scale(0, 100, labelW, right)
  return (
    <svg viewBox={`0 0 ${W} ${h}`} className="chart" role="img" aria-label={aria}>
      {[0, 25, 50, 75, 100].map(v => (
        <g key={v}>
          <line x1={x(v)} x2={x(v)} y1={top} y2={axisY - 4} className="ch-grid" />
          <text x={x(v)} y={axisY + 6} textAnchor="middle">{`${v}%`}</text>
        </g>
      ))}
      {spec.rows.map((r, i) => {
        const y0 = top + i * rowH + 4
        let acc = 0
        return (
          <g key={r.label}>
            <text x={labelW - 8} y={y0 + (rowH - 8) / 2} dy="0.32em" textAnchor="end">{r.label.length > 20 ? `${r.label.slice(0, 19)}…` : r.label}</text>
            {r.parts.map((p, k) => {
              const x0 = x(acc), w = x(acc + p.pct) - x0
              acc += p.pct
              return (
                <g key={p.label}>
                  <rect x={x0} y={y0} width={Math.max(0, w)} height={rowH - 8} fill={KM_SERIES[k % KM_SERIES.length]} fillOpacity={0.85} stroke="var(--surface)" strokeWidth={1}>
                    <title>{`${r.label} · ${p.label}: n = ${p.n} (${fmt(p.pct)}%)`}</title>
                  </rect>
                  {w > 34 && <text x={x0 + w / 2} y={y0 + (rowH - 8) / 2} dy="0.32em" textAnchor="middle" style={{ fill: '#fff', fontWeight: 600 }}>{`${Math.round(p.pct)}%`}</text>}
                </g>
              )
            })}
            <text x={right + 6} y={y0 + (rowH - 8) / 2} dy="0.32em">{`n = ${r.n}`}</text>
          </g>
        )
      })}
      {(() => {
        let lx = labelW
        return spec.levels.map((l, k) => {
          const item = (
            <g key={l}>
              <rect x={lx} y={legendY} width={12} height={12} rx={2} fill={KM_SERIES[k % KM_SERIES.length]} fillOpacity={0.85} />
              <text x={lx + 17} y={legendY + 6} dy="0.32em">{`${spec.col}: ${l}`}</text>
            </g>
          )
          lx += 30 + Math.min(28, spec.col.length + l.length + 2) * 7
          return item
        })
      })()}
    </svg>
  )
}

function Boxes({ spec }: { spec: Extract<ChartSpec, { kind: 'box' }> }) {
  const { t } = useTranslation()
  const all = spec.boxes.flatMap(b => [b.lo, b.hi, ...b.outliers])
  if (!all.length) return null
  const lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.05 || 1
  const y = scale(lo - pad, hi + pad, H - M.b, M.t)
  const band = (W - M.l - M.r) / spec.boxes.length, bw = Math.min(60, band * 0.5)
  const maxLabel = spec.boxes.length <= 3 ? 24 : 14
  const tip = (b: BoxStats) => `${b.group}: n = ${b.n}\n${t('analysis.chart.median')} ${fmt(b.median)}; Q1–Q3 ${fmt(b.q1)}–${fmt(b.q3)}\nmin ${fmt(b.min)}, max ${fmt(b.max)}`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={t(spec.paired ? 'analysis.chart.boxPaired' : 'analysis.chart.box', { col: spec.column, group: spec.group })}>
      <Axes y={y} yTicks={ticks(lo - pad, hi + pad)} xLabel={spec.paired ? '' : spec.group} yLabel={spec.paired ? t('analysis.chart.value') : spec.column} />
      {spec.boxes.map((b, i) => {
        const cx = M.l + band * (i + 0.5)
        return (
          <g key={b.group} className="ch-box">
            <title>{tip(b)}</title>
            <line x1={cx} x2={cx} y1={y(b.hi)} y2={y(b.q3)} className="ch-whisker" />
            <line x1={cx} x2={cx} y1={y(b.q1)} y2={y(b.lo)} className="ch-whisker" />
            <line x1={cx - bw / 4} x2={cx + bw / 4} y1={y(b.hi)} y2={y(b.hi)} className="ch-whisker" />
            <line x1={cx - bw / 4} x2={cx + bw / 4} y1={y(b.lo)} y2={y(b.lo)} className="ch-whisker" />
            <rect x={cx - bw / 2} y={y(b.q3)} width={bw} height={Math.max(1, y(b.q1) - y(b.q3))} rx={4} className="ch-mark ch-boxfill" />
            <line x1={cx - bw / 2} x2={cx + bw / 2} y1={y(b.median)} y2={y(b.median)} className="ch-median" />
            {b.outliers.slice(0, 60).map((o, k) => <circle key={k} cx={cx} cy={y(o)} r={3.5} className="ch-outlier"><title>{fmt(o)}</title></circle>)}
            <text x={cx} y={H - M.b + 18} textAnchor="middle">{b.group.length > maxLabel ? `${b.group.slice(0, maxLabel - 1)}…` : b.group}</text>
          </g>
        )
      })}
    </svg>
  )
}

function Points({ points, line, xLabel, yLabel, aria }: { points: Point[]; line: { a: number; b: number } | null; xLabel: string; yLabel: string; aria: string }) {
  const clip = useId().replace(/:/g, '')   // линия регрессии / Q–Q не выходит за область графика
  if (!points.length) return null
  const xs = points.map(p => p.x), ys = points.map(p => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const px = (x1 - x0) * 0.04 || 1, py = (y1 - y0) * 0.06 || 1
  const x = scale(x0 - px, x1 + px, M.l, W - M.r), y = scale(y0 - py, y1 + py, H - M.b, M.t)
  const shown = points.length > 2000 ? points.filter((_, i) => i % Math.ceil(points.length / 2000) === 0) : points
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={aria}>
      <Axes y={y} yTicks={ticks(y0 - py, y1 + py)} x={x} xTicks={ticks(x0 - px, x1 + px, 6)} xLabel={xLabel} yLabel={yLabel} />
      <clipPath id={clip}><rect x={M.l} y={M.t} width={W - M.l - M.r} height={H - M.t - M.b} /></clipPath>
      {line && <line className="ch-line" clipPath={`url(#${clip})`} x1={x(x0 - px)} x2={x(x1 + px)} y1={y(line.a + line.b * (x0 - px))} y2={y(line.a + line.b * (x1 + px))} />}
      {shown.map((p, i) => <circle key={i} cx={x(p.x)} cy={y(p.y)} r={4} className="ch-dot"><title>{`${fmt(p.x)}; ${fmt(p.y)}`}</title></circle>)}
    </svg>
  )
}

/** Кривые выживаемости Каплана–Мейера: ступеньки, «+» — цензурирование; группы различаются цветом. */
const KM_SERIES = ['var(--accent)', 'var(--warn)', 'var(--bad)', 'var(--ink-2)', 'var(--ok)', 'var(--chart)']
// сплошные линии, кривые различаются цветом: пунктир на ступеньках выглядит рваным (как в Word)
const KM_DASH = ['']
function KmChart({ curves, time, aria }: { curves: KmCurve[]; time: string; aria: string }) {
  const { t } = useTranslation()
  const tMax = Math.max(1, ...curves.flatMap(c => [...c.steps, ...c.censored].map(p => p.x)))
  const x = scale(0, tMax, M.l, W - M.r), y = scale(0, 1, H - M.b, M.t)
  const path = (c: KmCurve) => {
    let d = `M${x(0)},${y(1)}`
    c.steps.slice(1).forEach(p => { d += `H${x(p.x)}V${y(p.y)}` })
    const last = Math.max(c.steps[c.steps.length - 1].x, ...c.censored.map(p => p.x))
    return d + `H${x(last)}`
  }
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={aria}>
        <Axes y={y} yTicks={[0, 0.25, 0.5, 0.75, 1]} x={x} xTicks={ticks(0, tMax, 6)} xLabel={time} yLabel={t('analysis.chart.survival')} />
        {curves.map((c, i) => (
          <g key={c.label} style={{ color: KM_SERIES[i % KM_SERIES.length] }}>
            <path d={path(c)} fill="none" stroke="currentColor" strokeWidth={2.5} strokeDasharray={KM_DASH[i % KM_DASH.length]}>
              <title>{`${c.label || t('analysis.chart.all')}: n = ${c.n}, ${t('analysis.chart.events')} ${c.events}`}</title>
            </path>
            {c.censored.slice(0, 300).map((p, k) => (
              <path key={k} d={`M${x(p.x) - 4},${y(p.y)}h8M${x(p.x)},${y(p.y) - 4}v8`} stroke="currentColor" strokeWidth={1.5}>
                <title>{`${fmt(p.x)}: S = ${fmt(p.y)}`}</title>
              </path>
            ))}
          </g>
        ))}
      </svg>
      {curves.length > 1 && (
        <div className="small" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 18px', marginTop: 4 }}>
          {curves.map((c, i) => (
            <span key={c.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <svg width="28" height="10" aria-hidden="true"><line x1="0" x2="28" y1="5" y2="5" stroke={KM_SERIES[i % KM_SERIES.length]} strokeWidth="2.5" strokeDasharray={KM_DASH[i % KM_DASH.length]} /></svg>
              {`${c.label} (n = ${c.n})`}
            </span>
          ))}
        </div>
      )}
    </>
  )
}

export function Chart({ spec }: { spec: ChartSpec }) {
  const { t } = useTranslation()
  const caption = (() => {
    switch (spec.kind) {
      case 'histogram': return t('analysis.chart.histogram', { col: spec.column })
      case 'bar': return t('analysis.chart.bar', { col: spec.column })
      case 'box': return t(spec.paired ? 'analysis.chart.boxPaired' : 'analysis.chart.box', { col: spec.column, group: spec.group })
      case 'scatter': return `${t('analysis.chart.scatter', { x: spec.x, y: spec.y })}${Number.isFinite(spec.r) ? ` · r = ${fmt(spec.r)}` : ''}`
      case 'qq': return t('analysis.chart.qq', { col: spec.column })
      case 'km': return t('analysis.chart.km', { col: spec.time })
      case 'stack': return t('analysis.chart.stack', { col: spec.col, row: spec.row })
    }
  })()
  return (
    <figure className="chart-fig">
      <figcaption className="small"><b>{caption}</b></figcaption>
      {spec.kind === 'histogram' && <Histogram spec={spec} />}
      {spec.kind === 'bar' && <Bars spec={spec} />}
      {spec.kind === 'box' && <Boxes spec={spec} />}
      {spec.kind === 'scatter' && <Points points={spec.points} line={spec.line} xLabel={spec.x} yLabel={spec.y} aria={caption} />}
      {spec.kind === 'km' && <KmChart curves={spec.curves} time={spec.time} aria={caption} />}
      {spec.kind === 'stack' && <Stack spec={spec} aria={caption} />}
      {spec.kind === 'qq' && <Points points={spec.points} line={spec.line} xLabel={t('analysis.chart.theoretical')} yLabel={spec.column} aria={caption} />}
      <p className="small muted" style={{ margin: '4px 0 0' }}>{t(`analysis.chart.hint.${spec.kind}`)}</p>
    </figure>
  )
}
