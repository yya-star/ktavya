import { trackRow } from './docxtrack.js'
import { patchRowChange } from '../../word/wordmode/trackPatch.js'
import { tableHeaderCount } from '../../doc/tableheaders.js'
import { same } from '../../doc/tableedges.js'
import { property } from './docxprops.js'
import { TableGrid } from '../../doc/tablegrid.js'
import { tableFaces } from '../../doc/tableface.js'
import {
  cellBorders,
  cellDirection,
  cellMargins,
  inked,
  newTableProps,
  patchCellLook,
  patchTableLook
} from './docxtablelook.js'
import { patchCellWidth, patchRowSize, patchTableSize, resized, rowSize, tableSizes } from './docxtablesize.js'
// Shared table construction for new documents and new tables in Word mode.
// Read-back of imported tables keeps the original property fragments.
const VALIGN = { middle: 'center', bottom: 'bottom' }
const cellVAlign = valign => (VALIGN[valign] ? `<w:vAlign w:val="${VALIGN[valign]}"/>` : '')

function color(value) {
  const hex = /^#([a-f\d]{6})$/i.exec(value || '')
  if (hex) return hex[1].toUpperCase()
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(value || '')
  return rgb && rgb.slice(1).every(c => +c <= 255)
    ? rgb
        .slice(1)
        .map(c => Number(c).toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase()
    : null
}
const shading = fill => (fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : '')
const span = cell => Math.max(1, cell.attrs.colspan || 1)

function rowProperties(row, repeated, original, table) {
  if (!original)
    return '<w:trPr>' + rowSize(row.attrs) + (repeated ? '<w:tblHeader/>' : '') + trackRow(row, table) + '</w:trPr>'
  const trPr = patchRowChange(patchRowSize(original, row.attrs), row, table, original.tc, trackRow(row, table))
  const wasHeader = original.header ?? /<w:tblHeader\b(?![^>]*w:val="(?:0|false|off)")/.test(original.trPr)
  if (wasHeader === repeated) return trPr
  return property(trPr, 'trPr', 'tblHeader', repeated ? '<w:tblHeader/>' : '', 'tblCellSpacing|jc|hidden|ins|del')
}

// width – רוחב התא; בתא מקורי של Word הוא נכתב רק כשמידות הטבלה השתנו. face – המראה המחושב של תא בטבלה חדשה;
// reset – בטבלה מקורית, צורת הגבולות של כולה השתנתה
function cellProperties(cell, original, index, { continuation = false, width = '', face = null, reset = false }) {
  const fill = color(cell.attrs.background)
  if (original) {
    let xml = original.cells[index]
    // Word suppresses text inside a continuation cell. Only reopen a merge
    // when the author actually entered content in that cell.
    if (xml && !continuation && xml.includes('vMerge') && (cell.childCount > 1 || cell.firstChild?.content.size)) {
      const direct = xml.split('<w:tcPrChange', 1)[0].match(/<w:vMerge\b[^>]*>/)?.[0]
      if (direct && !/w:val="restart"/.test(direct))
        xml = property(xml, 'tcPr', 'vMerge', '<w:vMerge w:val="restart"/>', '')
    }
    const prior = original.fills?.[index]
    if (!((!original.fills && !fill) || color(prior) === fill))
      xml = property(
        xml,
        'tcPr',
        'shd',
        shading(fill),
        'noWrap|tcMar|textDirection|tcFitText|vAlign|hideMark|cellIns|cellDel|cellMerge'
      )
    const was = { edges: original.edges?.[index], pad: original.pads?.[index], turn: original.turns?.[index] }
    xml = patchCellLook(xml, was, cell.attrs, reset)
    if ((original.valigns?.[index] ?? null) !== (cell.attrs.valign ?? null))
      xml = property(xml, 'tcPr', 'vAlign', cellVAlign(cell.attrs.valign), 'hideMark|headers|cellIns|cellDel|cellMerge')
    return width ? patchCellWidth(xml, width) : xml
  }
  const wide = span(cell) > 1 ? `<w:gridSpan w:val="${span(cell)}"/>` : ''
  const merge = continuation ? '<w:vMerge/>' : cell.attrs.rowspan > 1 ? '<w:vMerge w:val="restart"/>' : ''
  return (
    '<w:tcPr>' +
    width +
    wide +
    merge +
    cellBorders(cell, face) +
    shading(fill || color(!cell.attrs.background && face?.fill)) +
    cellMargins(cell) +
    cellDirection(cell) +
    cellVAlign(cell.attrs.valign) +
    '</w:tcPr>'
  )
}

// טבלה שיובאה מ־Word: נשארת כמו שהייתה, חוץ ממה שהמשתמש שינה ברושם (מידות, גבולות, יישור)
function originalTable(original, table, sizes) {
  const at = original.pre.indexOf('<w:tblGrid')
  let pr = at < 0 ? original.pre : original.pre.slice(0, at),
    grid = at < 0 ? '' : original.pre.slice(at)
  if (!/^<w:tblPr/.test(pr)) return original.pre
  if (sizes) [pr, grid] = patchTableSize(pr, grid, sizes)
  pr = patchTableLook(pr, original, table)
  return pr + grid
}

// המראה המחושב של התא במקום [שורה, תא]
function facesByPlace(table) {
  const grid = new TableGrid(table),
    faces = tableFaces(table, grid)
  if (!faces) return null
  const rows = grid.rows.map(() => [])
  for (const cell of grid.cells) rows[cell.row].push(faces.get(cell))
  return ([r, i]) => rows[r][i]
}

/** @param {any} table @param {(node: any) => string} block @param {any} [original] הטבלה כפי שנקראה מקובץ Word
 * @param {boolean} [named] הסגנונות של רושם מוגדרים במסמך (docxtablelook.js lookStyles) */
export function writeTable(table, block, original = null, named = false) {
  const sizes = !original || resized(original, table) ? tableSizes(table) : null
  const reset = !!original && !same(original.borders, table.attrs.borders)
  const faces = original ? null : facesByPlace(table)
  let xml =
    '<w:tbl>' + (original ? originalTable(original, table, sizes) : newTableProps(table, sizes, named) + sizes.grid)
  // ProseMirror omits cells covered by a rowspan. Word requires an empty
  // continuation cell in the same grid position on every subsequent row.
  const spans = new Map()
  const headings = tableHeaderCount(table)
  table.forEach((row, _, r) => {
    const style = original?.rows[r]
    xml +=
      '<w:tr>' +
      rowProperties(
        row,
        r < headings || !!(style?.header && row.firstChild?.type.name === 'table_header'),
        style,
        table
      )
    let column = 0
    function continuations() {
      while (spans.has(column)) {
        const entry = spans.get(column),
          kept = style?.conts?.[column]
        // תא ההמשך של Word נשאר כמו שהיה, חוץ ממה שהשתנה בתא כולו
        if (kept)
          xml += kept.xml.replace(kept.tcPr, () =>
            cellProperties(
              entry.cell,
              { ...original.rows[entry.at[0]], cells: { [entry.at[1]]: kept.tcPr } },
              entry.at[1],
              {
                continuation: true,
                width: sizes?.cell(entry.cell) || '',
                reset
              }
            )
          )
        else
          xml +=
            '<w:tc>' +
            cellProperties(entry.cell, null, 0, {
              continuation: true,
              width: sizes.cell(entry.cell),
              face: faces?.(entry.at)
            }) +
            '<w:p/></w:tc>'
        if (--entry.remaining === 0) spans.delete(column)
        column += span(entry.cell)
      }
    }
    row.forEach((cell, __, i) => {
      continuations()
      const face = faces?.([r, i])
      let inner = ''
      cell.forEach(p => {
        inner += block(inked(p, face))
      })
      // תא ב־Word חייב להסתיים בפסקה
      if (inner.endsWith('</w:tbl>')) inner += '<w:p/>'
      xml +=
        '<w:tc>' +
        cellProperties(cell, style, i, { width: sizes?.cell(cell) || '', face, reset }) +
        (inner || '<w:p/>') +
        '</w:tc>'
      if (cell.attrs.rowspan > 1) spans.set(column, { cell, at: [r, i], remaining: cell.attrs.rowspan - 1 })
      column += span(cell)
    })
    continuations()
    xml += '</w:tr>'
  })
  return xml + '</w:tbl>'
}
