/**
 * Минимальный ZIP без сжатия (метод STORE) — для файлов Word/Excel (.docx/.xlsx — это ZIP с XML).
 * Без сторонних библиотек: CRC-32 + локальные заголовки + центральный каталог. Имена — UTF-8.
 */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export type ZipEntry = { name: string; data: string | Uint8Array }

export function zip(entries: ZipEntry[]): Uint8Array {
  const enc = new TextEncoder()
  const files = entries.map(e => {
    const name = enc.encode(e.name), data = typeof e.data === 'string' ? enc.encode(e.data) : e.data
    return { name, data, crc: crc32(data) }
  })
  const size = files.reduce((s, f) => s + 30 + f.name.length + f.data.length + 46 + f.name.length, 0) + 22
  const out = new Uint8Array(size), dv = new DataView(out.buffer)
  let pos = 0
  const offsets: number[] = []
  // DOS-время: 1 января 2026, 00:00 (дата в архиве не важна)
  const TIME = 0, DATE = ((2026 - 1980) << 9) | (1 << 5) | 1
  for (const f of files) {
    offsets.push(pos)
    dv.setUint32(pos, 0x04034b50, true); dv.setUint16(pos + 4, 20, true); dv.setUint16(pos + 6, 0x0800, true)
    dv.setUint16(pos + 8, 0, true); dv.setUint16(pos + 10, TIME, true); dv.setUint16(pos + 12, DATE, true)
    dv.setUint32(pos + 14, f.crc, true); dv.setUint32(pos + 18, f.data.length, true); dv.setUint32(pos + 22, f.data.length, true)
    dv.setUint16(pos + 26, f.name.length, true); dv.setUint16(pos + 28, 0, true)
    out.set(f.name, pos + 30); out.set(f.data, pos + 30 + f.name.length)
    pos += 30 + f.name.length + f.data.length
  }
  const cdStart = pos
  files.forEach((f, i) => {
    dv.setUint32(pos, 0x02014b50, true); dv.setUint16(pos + 4, 20, true); dv.setUint16(pos + 6, 20, true)
    dv.setUint16(pos + 8, 0x0800, true); dv.setUint16(pos + 10, 0, true); dv.setUint16(pos + 12, TIME, true); dv.setUint16(pos + 14, DATE, true)
    dv.setUint32(pos + 16, f.crc, true); dv.setUint32(pos + 20, f.data.length, true); dv.setUint32(pos + 24, f.data.length, true)
    dv.setUint16(pos + 28, f.name.length, true); dv.setUint16(pos + 30, 0, true); dv.setUint16(pos + 32, 0, true)
    dv.setUint16(pos + 34, 0, true); dv.setUint16(pos + 36, 0, true); dv.setUint32(pos + 38, 0, true); dv.setUint32(pos + 42, offsets[i], true)
    out.set(f.name, pos + 46)
    pos += 46 + f.name.length
  })
  dv.setUint32(pos, 0x06054b50, true); dv.setUint16(pos + 8, files.length, true); dv.setUint16(pos + 10, files.length, true)
  dv.setUint32(pos + 12, pos - cdStart, true); dv.setUint32(pos + 16, cdStart, true)
  return out
}
