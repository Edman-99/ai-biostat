import { describe, expect, it } from 'vitest'
import { decodeCsv, parseCsv, toEngineCsv } from './analysis/Dataset'

describe('CSV из русского Excel', () => {
  it('числа с запятой уходят в R/Python с точкой, текст не меняется', () => {
    const ds = parseCsv('ИМТ;Группа;Код\n31,2;А, Б;1\n28;В;2\n', 'f.csv')
    expect(toEngineCsv(ds)).toBe('ИМТ,Группа,Код\n31.2,"А, Б",1\n28,В,2')
  })
  it('Windows-1251 и UTF-8 читаются одинаково', () => {
    const cp1251 = new Uint8Array([0xcf, 0xee, 0xeb, 0x3b, 0x78])            // «Пол;x»
    expect(decodeCsv(cp1251.buffer)).toBe('Пол;x')
    expect(decodeCsv(new TextEncoder().encode('Пол;x').buffer as ArrayBuffer)).toBe('Пол;x')
  })
})
