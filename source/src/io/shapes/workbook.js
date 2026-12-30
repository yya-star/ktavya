// @ts-check
// גיליון Excel קטן עם נתוני התרשים: הקטגוריות בעמודה הראשונה, וסדרה בכל עמודה שאחריה. מוטמע בקובץ Word.
import { strToU8, zipSync } from 'fflate'
import { X } from '../export/xmlesc.js'

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const RELS = 'http://schemas.openxmlformats.org/package/2006/relationships'
const DOC = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml'

/** @param {number} column @param {number} row מאפס; עד 26 עמודות */
export const cellRef = (column, row) => `$${String.fromCharCode(65 + column)}$${row + 1}`

const cell = (column, row, v) => {
  const at = `r="${cellRef(column, row).replaceAll('$', '')}"`
  if (v == null || v === '') return ''
  return typeof v === 'number'
    ? `<c ${at}><v>${v}</v></c>`
    : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`
}

/** @param {any} s אובייקט מסוג chart @returns {Uint8Array} קובץ xlsx */
export function chartWorkbook(s) {
  const rows = [['', ...s.series.map(r => r.name)], ...s.labels.map((t, i) => [t, ...s.series.map(r => r.values[i])])]
  const sheet = rows
    .map((cells, r) => `<row r="${r + 1}">${cells.map((v, c) => cell(c, r, v)).join('')}</row>`)
    .join('')
  const files = {
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TYPE}.worksheet+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${DOC}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${MAIN}" xmlns:r="${DOC}"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${DOC}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${MAIN}"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews><sheetData>${sheet}</sheetData></worksheet>`
  }
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, xml]) => [name, strToU8(HEAD + xml)])))
}
