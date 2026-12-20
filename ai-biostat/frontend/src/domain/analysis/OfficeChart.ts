import { zip } from '@/core/Zip'
import type { ChartSpec } from './ChartData'

/**
 * Редактируемая диаграмма Word (v0.47.0): .docx с настоящей диаграммой Office (DrawingML chart) и вложенной таблицей Excel —
 * в Word можно менять цвета, подписи, шрифты и сами числа («Изменить данные»). Копируется в свой документ как обычная диаграмма.
 * «Ящик с усами» — классическим способом Excel: невидимое основание до Q1 + два блока (Q1–Me, Me–Q3) + «усы» планками погрешностей.
 */
export interface OfficeSeries {
  name: string
  values?: number[]                 // столбчатая: по категориям
  x?: number[]; y?: number[]        // точечная
  color?: string; noFill?: boolean
  marker?: 'circle' | 'plus' | 'none'; line?: boolean; dash?: boolean
  errMinus?: number[]; errPlus?: number[]
  hideInLegend?: boolean
}
export interface OfficeChartModel {
  title: string; xTitle: string; yTitle: string
  type: 'bar' | 'scatter'
  barDir?: 'col' | 'bar'; grouping?: 'clustered' | 'stacked' | 'percentStacked'; gap?: number; reverseCats?: boolean
  cats?: string[]; series: OfficeSeries[]; legend: boolean
  yMin?: number; yMax?: number; xMin?: number; xMax?: number
}

export const PALETTE = ['1F6F86', 'B07A2A', 'C0504D', '5B6770', '3A8F5C', '7A5BA6']
const RED = 'C0504D'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const num = (x: number) => (Number.isFinite(x) ? String(Math.round(x * 1e6) / 1e6) : '')
function colName(i: number): string { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26) } return s }
const ref = (c: number, r1: number, r2?: number) => `Sheet1!$${colName(c)}$${r1}${r2 !== undefined ? `:$${colName(c)}$${r2}` : ''}`

/** Красивые границы оси по данным (ось не от нуля — точки и «ящики» не сжимаются). */
export function niceBounds(lo: number, hi: number): { min: number; max: number } {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { min: 0, max: 1 }
  if (lo === hi) { lo -= 1; hi += 1 }
  const raw = (hi - lo) / 5, pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(k => k * pow).find(v => v >= raw) ?? raw
  return { min: Math.floor(lo / step) * step, max: Math.ceil(hi / step) * step }
}

/** ChartSpec графика сайта → модель диаграммы Office. */
export function officeModel(spec: ChartSpec, title: string, t: (k: string, p?: Record<string, unknown>) => string, lang: string): OfficeChartModel {
  const dec = (x: number) => { const s = String(Math.round(x * 100) / 100); return lang === 'en' ? s : s.replace('.', ',') }
  const count = t('analysis.chart.count')
  switch (spec.kind) {
    case 'histogram':
      return { title, xTitle: spec.column, yTitle: count, type: 'bar', barDir: 'col', grouping: 'clustered', gap: 0, legend: false,
        cats: spec.bins.map(b => `${dec(b.from)}–${dec(b.to)}`), series: [{ name: count, values: spec.bins.map(b => b.n), color: PALETTE[0] }] }
    case 'bar':
      return { title, xTitle: spec.column, yTitle: count, type: 'bar', barDir: 'bar', grouping: 'clustered', gap: 40, legend: false, reverseCats: true,
        cats: spec.bars.map(b => b.label), series: [{ name: count, values: spec.bars.map(b => b.n), color: PALETTE[0] }] }
    case 'box': {
      const bx = spec.boxes
      const lo = Math.min(...bx.map(b => b.lo)), hi = Math.max(...bx.map(b => b.hi))
      const { min: yMin } = niceBounds(lo - (hi - lo) * 0.05, hi)   // запас снизу: «ус» не упирается в ось
      return { title, xTitle: spec.paired ? '' : spec.group, yTitle: spec.column, type: 'bar', barDir: 'col', grouping: 'stacked', gap: 80, legend: false, yMin,
        cats: bx.map(b => b.group), series: [
          { name: 'Q1', values: bx.map(b => b.q1), noFill: true, errMinus: bx.map(b => b.q1 - b.lo) },
          { name: `${t('analysis.chart.median')} − Q1`, values: bx.map(b => b.median - b.q1), color: PALETTE[0] },
          { name: `Q3 − ${t('analysis.chart.median')}`, values: bx.map(b => b.q3 - b.median), color: PALETTE[0], errPlus: bx.map(b => b.hi - b.q3) },
        ] }
    }
    case 'scatter': case 'qq': {
      const xs = spec.points.map(p => p.x)
      const x0 = Math.min(...xs), x1 = Math.max(...xs)
      const series: OfficeSeries[] = [{ name: spec.kind === 'qq' ? spec.column : `${spec.x}; ${spec.y}`, x: xs, y: spec.points.map(p => p.y), marker: 'circle', line: false, color: PALETTE[0] }]
      if (spec.line) series.push({ name: t(spec.kind === 'qq' ? 'analysis.word.qqline' : 'analysis.word.fit'), x: [x0, x1], y: [spec.line.a + spec.line.b * x0, spec.line.a + spec.line.b * x1], marker: 'none', line: true, color: RED })
      const ys = spec.points.map(p => p.y), bx = niceBounds(x0, x1), by = niceBounds(Math.min(...ys), Math.max(...ys))
      return { title, xTitle: spec.kind === 'qq' ? t('analysis.chart.theoretical') : spec.x, yTitle: spec.kind === 'qq' ? spec.column : spec.y, type: 'scatter', legend: false, series,
        xMin: bx.min, xMax: bx.max, yMin: by.min, yMax: by.max }
    }
    case 'km': {
      const series: OfficeSeries[] = []
      spec.curves.forEach((c, i) => {
        const xs: number[] = [0], ys: number[] = [1]
        c.steps.slice(1).forEach(p => { xs.push(p.x, p.x); ys.push(ys[ys.length - 1], p.y) })
        const last = Math.max(c.steps[c.steps.length - 1].x, ...c.censored.map(p => p.x))
        xs.push(last); ys.push(ys[ys.length - 1])
        const name = c.label || t('analysis.chart.all')
        // В Word пунктир на ступенчатой кривой рвется (узор начинается заново в каждой точке) — линии сплошные, различаются цветом
        series.push({ name: `${name} (n = ${c.n})`, x: xs, y: ys, marker: 'none', line: true, color: PALETTE[i % PALETTE.length] })
        if (c.censored.length) series.push({ name: `${name}: +`, x: c.censored.map(p => p.x), y: c.censored.map(p => p.y), marker: 'plus', line: false, color: PALETTE[i % PALETTE.length], hideInLegend: true })
      })
      const tMax = Math.max(...spec.curves.flatMap(c => [...c.steps, ...c.censored].map(p => p.x)))
      return { title, xTitle: spec.time, yTitle: t('analysis.chart.survival'), type: 'scatter', legend: spec.curves.length > 1, yMin: 0, yMax: 1, xMin: 0, xMax: niceBounds(0, tMax).max, series }
    }
    case 'stack':
      return { title, xTitle: '%', yTitle: spec.row, type: 'bar', barDir: 'bar', grouping: 'percentStacked', gap: 50, legend: true, reverseCats: true,
        cats: spec.rows.map(r => r.label), series: spec.levels.map((l, k) => ({ name: `${spec.col}: ${l}`, values: spec.rows.map(r => r.parts[k].n), color: PALETTE[k % PALETTE.length] })) }
  }
}

// ---------- XML ----------
const rich = (text: string, sz: number, bold = false, rot = false) =>
  `<c:tx><c:rich><a:bodyPr${rot ? ' rot="-5400000" vert="horz"' : ''}/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}" b="${bold ? 1 : 0}"/></a:pPr><a:r><a:rPr lang="ru-RU" sz="${sz}" b="${bold ? 1 : 0}"/><a:t>${esc(text)}</a:t></a:r></a:p></c:rich></c:tx>`
const titleXml = (text: string, sz: number, bold = false, rot = false) => (text ? `<c:title>${rich(text, sz, bold, rot)}<c:overlay val="0"/></c:title>` : '')
const fill = (s: OfficeSeries) => (s.noFill ? '<a:noFill/>' : `<a:solidFill><a:srgbClr val="${s.color ?? PALETTE[0]}"/></a:solidFill>`)
const strCache = (vals: string[]) => `<c:ptCount val="${vals.length}"/>${vals.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(v)}</c:v></c:pt>`).join('')}`
const numCache = (vals: number[]) => `<c:formatCode>General</c:formatCode><c:ptCount val="${vals.length}"/>${vals.map((v, i) => (Number.isFinite(v) ? `<c:pt idx="${i}"><c:v>${num(v)}</c:v></c:pt>` : '')).join('')}`
const errBars = (type: 'plus' | 'minus', vals: number[], dir: boolean) =>
  `<c:errBars>${dir ? '<c:errDir val="y"/>' : ''}<c:errBarType val="${type}"/><c:errValType val="cust"/><c:noEndCap val="0"/>` +
  `<c:${type}><c:numLit>${numCache(vals)}</c:numLit></c:${type}><c:spPr><a:ln w="15875"><a:solidFill><a:srgbClr val="404040"/></a:solidFill></a:ln></c:spPr></c:errBars>`

/** Раскладка таблицы Excel: столбчатая — A: категории, B..: ряды; точечная — у каждого ряда два столбца (x, y). */
function sheetRows(m: OfficeChartModel): (string | number)[][] {
  if (m.type === 'bar') {
    const cats = m.cats ?? []
    return [['', ...m.series.map(s => s.name)], ...cats.map((c, i) => [c, ...m.series.map(s => s.values?.[i] ?? NaN)])]
  }
  const len = Math.max(...m.series.map(s => s.x?.length ?? 0))
  const head = m.series.flatMap(s => [`${s.name} — X`, s.name])
  return [head, ...Array.from({ length: len }, (_, r) => m.series.flatMap(s => [s.x?.[r] ?? NaN, s.y?.[r] ?? NaN]))]
}

export function chartXml(m: OfficeChartModel): string {
  const A1 = 111111, A2 = 222222
  let groups = ''
  if (m.type === 'bar') {
    const n = m.cats?.length ?? 0
    const sers = m.series.map((s, i) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>` +
      `<c:tx><c:strRef><c:f>${ref(i + 1, 1)}</c:f><c:strCache>${strCache([s.name])}</c:strCache></c:strRef></c:tx>` +
      `<c:spPr>${fill(s)}<a:ln>${s.noFill ? '<a:noFill/>' : '<a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill>'}</a:ln></c:spPr><c:invertIfNegative val="0"/>` +
      (s.errPlus ? errBars('plus', s.errPlus, false) : '') + (s.errMinus ? errBars('minus', s.errMinus, false) : '') +
      `<c:cat><c:strRef><c:f>${ref(0, 2, n + 1)}</c:f><c:strCache>${strCache(m.cats ?? [])}</c:strCache></c:strRef></c:cat>` +
      `<c:val><c:numRef><c:f>${ref(i + 1, 2, n + 1)}</c:f><c:numCache>${numCache(s.values ?? [])}</c:numCache></c:numRef></c:val></c:ser>`).join('')
    groups = `<c:barChart><c:barDir val="${m.barDir ?? 'col'}"/><c:grouping val="${m.grouping ?? 'clustered'}"/><c:varyColors val="0"/>${sers}` +
      `<c:gapWidth val="${m.gap ?? 80}"/>${m.grouping && m.grouping !== 'clustered' ? '<c:overlap val="100"/>' : ''}<c:axId val="${A1}"/><c:axId val="${A2}"/></c:barChart>`
  } else {
    const sers = m.series.map((s, i) => {
      const len = s.x?.length ?? 0
      const ln = s.line ? `<a:ln w="28575" cap="rnd"><a:solidFill><a:srgbClr val="${s.color ?? PALETTE[0]}"/></a:solidFill>${s.dash ? '<a:prstDash val="dash"/>' : ''}<a:round/></a:ln>` : '<a:ln w="19050"><a:noFill/></a:ln>'
      const mk = s.marker === 'none' || !s.marker ? '<c:marker><c:symbol val="none"/></c:marker>'
        : s.marker === 'plus' ? `<c:marker><c:symbol val="plus"/><c:size val="7"/><c:spPr><a:noFill/><a:ln w="12700"><a:solidFill><a:srgbClr val="${s.color ?? PALETTE[0]}"/></a:solidFill></a:ln></c:spPr></c:marker>`
          : `<c:marker><c:symbol val="circle"/><c:size val="5"/><c:spPr><a:solidFill><a:srgbClr val="${s.color ?? PALETTE[0]}"><a:alpha val="65000"/></a:srgbClr></a:solidFill><a:ln w="6350"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></c:spPr></c:marker>`
      return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:strRef><c:f>${ref(2 * i + 1, 1)}</c:f><c:strCache>${strCache([s.name])}</c:strCache></c:strRef></c:tx>` +
        `<c:spPr>${ln}</c:spPr>${mk}` +
        `<c:xVal><c:numRef><c:f>${ref(2 * i, 2, len + 1)}</c:f><c:numCache>${numCache(s.x ?? [])}</c:numCache></c:numRef></c:xVal>` +
        `<c:yVal><c:numRef><c:f>${ref(2 * i + 1, 2, len + 1)}</c:f><c:numCache>${numCache(s.y ?? [])}</c:numCache></c:numRef></c:yVal><c:smooth val="0"/></c:ser>`
    }).join('')
    groups = `<c:scatterChart><c:scatterStyle val="lineMarker"/><c:varyColors val="0"/>${sers}<c:axId val="${A1}"/><c:axId val="${A2}"/></c:scatterChart>`
  }
  const grid = '<c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="D9D9D9"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>'
  const axLine = '<c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="808080"/></a:solidFill></a:ln></c:spPr>'
  const scaling = (min?: number, max?: number, rev = false) => `<c:scaling><c:orientation val="${rev ? 'maxMin' : 'minMax'}"/>${max !== undefined ? `<c:max val="${num(max)}"/>` : ''}${min !== undefined ? `<c:min val="${num(min)}"/>` : ''}</c:scaling>`
  const horiz = m.type === 'bar' && m.barDir === 'bar'
  // категории: снизу (столбцы) или слева (полосы); значения — наоборот
  const catPos = horiz ? 'l' : 'b', valPos = horiz ? 'b' : 'l'
  const catTitle = horiz ? m.yTitle : m.xTitle, valTitle = horiz ? m.xTitle : m.yTitle
  const axes = m.type === 'bar'
    ? `<c:catAx><c:axId val="${A1}"/>${scaling(undefined, undefined, !!m.reverseCats)}<c:delete val="0"/><c:axPos val="${catPos}"/>${titleXml(catTitle, 1000, false, catPos === 'l')}` +
      `<c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="${m.yMin !== undefined ? 'low' : 'nextTo'}"/>${axLine}<c:crossAx val="${A2}"/><c:crosses val="autoZero"/>` +
      `<c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
      `<c:valAx><c:axId val="${A2}"/>${scaling(m.yMin, m.grouping === 'percentStacked' ? 1 : undefined)}<c:delete val="0"/><c:axPos val="${valPos}"/>${grid}${titleXml(valTitle, 1000, false, valPos === 'l')}` +
      `<c:numFmt formatCode="${m.grouping === 'percentStacked' ? '0%' : 'General'}" sourceLinked="0"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>${axLine}<c:crossAx val="${A1}"/>` +
      `<c:crosses val="${m.reverseCats ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`
    : `<c:valAx><c:axId val="${A1}"/>${scaling(m.xMin, m.xMax)}<c:delete val="0"/><c:axPos val="b"/>${titleXml(m.xTitle, 1000)}` +
      `<c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>${axLine}<c:crossAx val="${A2}"/><c:crosses val="min"/><c:crossBetween val="midCat"/></c:valAx>` +
      `<c:valAx><c:axId val="${A2}"/>${scaling(m.yMin, m.yMax)}<c:delete val="0"/><c:axPos val="l"/>${grid}${titleXml(m.yTitle, 1000, false, true)}` +
      `<c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>${axLine}<c:crossAx val="${A1}"/><c:crosses val="min"/><c:crossBetween val="midCat"/></c:valAx>`
  const hidden = m.series.map((s, i) => (s.hideInLegend ? `<c:legendEntry><c:idx val="${i}"/><c:delete val="1"/></c:legendEntry>` : '')).join('')
  const legend = m.legend ? `<c:legend><c:legendPos val="b"/>${hidden}<c:overlay val="0"/></c:legend>` : ''
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<c:roundedCorners val="0"/><c:chart>' + titleXml(m.title, 1300, true) + '<c:autoTitleDeleted val="0"/>' +
    `<c:plotArea><c:layout/>${groups}${axes}</c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>` +
    '<c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>' +
    '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1000"><a:solidFill><a:srgbClr val="404040"/></a:solidFill><a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:defRPr></a:pPr><a:endParaRPr lang="ru-RU"/></a:p></c:txPr>' +
    '<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>'
}

/** Вложенная таблица Excel с данными диаграммы. */
export function xlsx(rows: (string | number)[][]): Uint8Array {
  const cell = (v: string | number, c: number, r: number) => {
    const at = `${colName(c)}${r}`
    if (typeof v === 'number') return Number.isFinite(v) ? `<c r="${at}"><v>${num(v)}</v></c>` : ''
    return v === '' ? '' : `<c r="${at}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`
  }
  const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
    rows.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => cell(v, c, r + 1)).join('')}</row>`).join('') + '</sheetData></worksheet>'
  return zip([
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', data: sheet },
  ])
}

/** Документ Word: подпись + диаграмма (16 × 10 см) + примечание. */
export function chartDocx(m: OfficeChartModel, note: string): Uint8Array {
  const W = 5760000, H = 3600000
  const para = (text: string, extra = '') => `<w:p><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${extra}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`
  const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"><w:body>' +
    `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${W}" cy="${H}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>` +
    `<wp:docPr id="1" name="${esc(m.title || 'Chart')}"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart r:id="rId1"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>` +
    para(note, '<w:sz w:val="18"/><w:color w:val="666666"/>') +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>'
  return zip([
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
    { name: 'word/document.xml', data: doc },
    { name: 'word/_rels/document.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="charts/chart1.xml"/></Relationships>' },
    { name: 'word/charts/chart1.xml', data: chartXml(m) },
    { name: 'word/charts/_rels/chart1.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/package" Target="../embeddings/Microsoft_Excel_Worksheet.xlsx"/></Relationships>' },
    { name: 'word/embeddings/Microsoft_Excel_Worksheet.xlsx', data: xlsx(sheetRows(m)) },
  ])
}
