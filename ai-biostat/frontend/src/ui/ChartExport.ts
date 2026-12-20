/**
 * Выгрузка графика раздела «Анализ R / Python» (v0.45.1, специалисты и преподаватели): копировать в буфер, PNG, SVG.
 * График рисуется классами CSS с переменными темы, поэтому стили переносятся в сам SVG (в светлой теме, на белом фоне),
 * сверху — подпись графика, снизу — легенда кривых Каплана–Мейера (она на странице вне SVG). Подсказки <title> убираются.
 */
const SVG_NS = 'http://www.w3.org/2000/svg'
const PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-opacity', 'opacity',
  'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline', 'color']
const FONT = 'Arial, Helvetica, sans-serif'   // для журналов и Word: есть на любом компьютере
const PAD = 16
const SCALE = 4                                 // ~2700 px по ширине ≈ 300 dpi при ширине 23 см (требование журналов)

export interface ExportedChart { svg: string; width: number; height: number }

/**
 * «Журнальный» вид (v0.47.1): темные четкие подписи, черные оси, светлая сетка — поверх цветов страницы.
 * Ключ — класс элемента на странице (ui/Charts.tsx), '' — элемент без класса.
 */
const PUBLICATION: Record<string, string> = {
  'ch-label': 'fill:#1a1a1a;font-size:13px',
  'ch-grid': 'stroke:#e6e6e6;stroke-width:0.8',
  'ch-base': 'stroke:#1a1a1a;stroke-width:1.2',
  'ch-axis': 'stroke:#1a1a1a;stroke-width:1.2',
  'ch-whisker': 'stroke:#333333',
  'ch-outlier': 'fill:#ffffff;stroke:#333333',
}
const INK = '#262626'

function inlineStyles(src: Element, dst: Element) {
  const cs = getComputedStyle(src)
  const cls = (src.getAttribute('class') ?? '').split(/\s+/).find(c => c in PUBLICATION)
  // текст без класса (числа на осях, подписи групп) — темный; белые проценты внутри столбиков не трогаем
  const ink = src.tagName === 'text' && !cls && cs.fill !== 'rgb(255, 255, 255)' ? `;fill:${INK}` : ''
  const style = PROPS.map(p => `${p}:${cs.getPropertyValue(p)}`).join(';')
  dst.setAttribute('style', `${style};font-family:${FONT}${ink}${cls ? `;${PUBLICATION[cls]}` : ''}`)
  dst.removeAttribute('class')
  const a = src.children, b = dst.children
  for (let i = 0; i < a.length && i < b.length; i++) inlineStyles(a[i], b[i])
}

function el(name: string, attrs: Record<string, string | number>, text?: string) {
  const e = document.createElementNS(SVG_NS, name)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
  if (text !== undefined) e.textContent = text
  return e
}

/** Собирает самостоятельный SVG из <figure className="chart-fig">. */
export function exportChart(figure: HTMLElement): ExportedChart | null {
  const chart = figure.querySelector<SVGSVGElement>('svg.chart')
  if (!chart) return null
  const root = document.documentElement
  const theme = root.getAttribute('data-theme')
  root.setAttribute('data-theme', 'light')            // цвета светлой темы — для Word и печати
  try {
    const [, , w, h] = (chart.getAttribute('viewBox') ?? '0 0 640 360').split(/\s+/).map(Number)
    const caption = figure.querySelector('figcaption')?.textContent?.trim() ?? ''
    const legend = [...figure.querySelectorAll<HTMLElement>(':scope > div > span, :scope div.small > span')]
      .map(s => ({ line: s.querySelector('line'), text: s.textContent?.trim() ?? '' }))
      .filter(x => x.line && x.text)
    const top = caption ? PAD + 22 : PAD
    const legendH = legend.length ? 12 + legend.length * 18 : 0
    const W = w + PAD * 2, H = top + h + legendH + PAD

    const out = el('svg', { xmlns: SVG_NS, width: W, height: H, viewBox: `0 0 ${W} ${H}` })
    out.appendChild(el('rect', { x: 0, y: 0, width: W, height: H, fill: '#ffffff' }))
    if (caption) out.appendChild(el('text', { x: PAD, y: PAD + 14, 'font-family': FONT, 'font-size': 15, 'font-weight': 700, fill: '#111111' }, caption))

    const clone = chart.cloneNode(true) as SVGSVGElement
    inlineStyles(chart, clone)
    clone.querySelectorAll('title').forEach(t => t.remove())
    const g = el('g', { transform: `translate(${PAD},${top})` })
    while (clone.firstChild) g.appendChild(clone.firstChild)
    out.appendChild(g)

    legend.forEach((item, i) => {
      const y = top + h + 12 + i * 18 + 6
      const l = item.line!
      out.appendChild(el('line', { x1: PAD, x2: PAD + 28, y1: y, y2: y, stroke: getComputedStyle(l).stroke || '#000',
        'stroke-width': 2.5, 'stroke-dasharray': l.getAttribute('stroke-dasharray') ?? '' }))
      out.appendChild(el('text', { x: PAD + 36, y: y + 4, 'font-family': FONT, 'font-size': 12.5, fill: INK }, item.text))
    })
    return { svg: new XMLSerializer().serializeToString(out), width: W, height: H }
  } finally {
    if (theme === null) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', theme)
  }
}

/** PNG в высоком разрешении (×4), на белом фоне. */
export function chartPng(c: ExportedChart): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(new Blob([c.svg], { type: 'image/svg+xml;charset=utf-8' }))
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = c.width * SCALE; canvas.height = c.height * SCALE
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error('png'))), 'image/png')
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('svg')) }
    img.src = url
  })
}

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** Копирует PNG в буфер обмена (вставка в Word — Ctrl+V). false — браузер не умеет. */
export async function copyChart(c: ExportedChart): Promise<boolean> {
  if (!navigator.clipboard || typeof ClipboardItem === 'undefined') return false
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': chartPng(c) })])
    return true
  } catch { return false }
}
