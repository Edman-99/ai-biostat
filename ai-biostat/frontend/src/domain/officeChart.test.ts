import { describe, expect, it } from 'vitest'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { decodeCsv, parseCsv } from './analysis/Dataset'
import { chartFor } from './analysis/ChartData'
import { numericChecker } from './analysis/Methods'
import { chartDocx, chartXml, officeModel } from './analysis/OfficeChart'
import { crc32 } from '@/core/Zip'

const t = (k: string) => k.split('.').pop() ?? k

describe('редактируемая диаграмма Word (v0.47.0)', () => {
  it('CRC-32 как у zlib', () => { expect(crc32(new TextEncoder().encode('123456789')).toString(16)).toBe('cbf43926') })
  it('все виды графиков собираются в .docx; XML без незакрытых тегов', () => {
    const csv = 'g,y,x,t,s,b\n' + Array.from({ length: 40 }, (_, i) => `${i % 2 ? 'A' : 'B'},${100 + (i * 7) % 23},${i},${1 + (i % 13)},${i % 3 ? 'Да' : 'Нет'},${i % 4 ? 'Есть' : 'Нет'}`).join('\n')
    const ds = parseCsv(csv, 'x.csv'), isNum = numericChecker(ds)
    const specs = {
      histogram: chartFor('histogram', ds, { y: 'y' }, isNum), bar: chartFor('barchart', ds, { y: 'g' }, isNum),
      box: chartFor('boxplot', ds, { y: 'y', g: 'g' }, isNum), scatter: chartFor('scatter', ds, { x: 'x', y: 'y' }, isNum),
      qq: chartFor('qqplot', ds, { y: 'y' }, isNum), km: chartFor('logrank', ds, { time: 't', status: 's', g: 'g' }, isNum, { status: 'Да' }),
      stack: chartFor('chisq', ds, { a: 'g', b: 'b' }, isNum),
    }
    for (const [k, spec] of Object.entries(specs)) {
      expect(spec, k).not.toBeNull()
      const m = officeModel(spec!, `Тест ${k}`, t, 'ru')
      const xml = chartXml(m)
      expect((xml.match(/<c:ser>/g) ?? []).length).toBe(m.series.length)
      expect((xml.match(/<c:ser>/g) ?? []).length).toBe((xml.match(/<\/c:ser>/g) ?? []).length)
      const bytes = chartDocx(m, 'note')
      expect(bytes[0]).toBe(0x50); expect(bytes[1]).toBe(0x4b)
    }
  })
  // ручная проверка в Word: AIB_DOCX=папка npx vitest run officeChart — файлы для всех методов по демо-данным
  it.skipIf(!process.env.AIB_DOCX)('выгрузка .docx по демо-данным', () => {
    const dir = process.env.AIB_DOCX!; mkdirSync(dir, { recursive: true })
    const b = readFileSync(process.env.AIB_DEMO!)
    const ds = parseCsv(decodeCsv(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer), 'demo.csv'), isNum = numericChecker(ds)
    const runs: [string, string, Record<string, string | string[]>, Record<string, string>?][] = [
      ['histogram', 'histogram', { y: 'ИМТ' }], ['barchart', 'barchart', { y: 'Риск' }], ['boxplot', 'boxplot', { y: 'САД до', g: 'Риск' }],
      ['paired', 'paired', { a: 'САД до', b: 'САД после' }], ['scatter', 'pearson', { x: 'Возраст', y: 'САД до' }], ['qqplot', 'qqplot', { y: 'САД до' }],
      ['logrank', 'logrank', { time: 'Время наблюдения', status: 'Госпитализация', g: 'Лечение' }, { status: 'Да' }],
      ['km', 'km', { time: 'Время наблюдения', status: 'Госпитализация' }, { status: 'Да' }], ['chisq', 'chisq', { a: 'Лечение', b: 'Риск' }],
      ['diagnostic', 'diagnostic', { test: 'Экспресс-тест', ref: 'Диагноз по эталону' }],
    ]
    for (const [file, method, cols, ev] of runs) {
      const spec = chartFor(method, ds, cols, isNum, ev ?? {})!
      writeFileSync(`${dir}/${file}.docx`, chartDocx(officeModel(spec, `График ${file}`, t, 'ru'), 'Диаграмма редактируется.'))
    }
  })
})
