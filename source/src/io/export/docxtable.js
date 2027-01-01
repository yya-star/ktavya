import { trackRow } from './docxtrack.js'
import { patchRowChange } from '../../word/wordmode/trackPatch.js'
import { tableHeaderCount } from '../../doc/tableheaders.js'
import { same } from '../../doc/tableedges.js'
import { property } from './docxprops.js'
import { TableGrid } from '../../doc/tablegrid.js'
import { tableFaces } from '../../doc/tableface.js'
import { readLook } from '../../doc/tablelooks.js'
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

// מאפייני הטבלה ששונים בשורה הזאת (w:tblPrEx). מה שהמשתמש שינה בטבלה כולה חל גם על השורה
function rowExceptions(original, reset, resized) {
  const stale = [...(reset ? ['tblBorders'] : []), ...(resized ? ['tblW', 'tblInd', 'tblLayout'] : [])]
  let xml = original?.ex || ''
  for (const tag of stale) xml = xml.replace(new RegExp(`<w:${tag}\\b(?:[^>]*/>|[\\s\\S]*?</w:${tag}>)`), '')
  return xml
}

function rowProperties(row, repeated, original, table) {
  if (!original)
    return '<w:trPr>' + rowSize(row.attrs) + (repeated ? '<w:tblHeader/>' : '') + trackRow(row, table) + '</w:trPr>'
  const trPr = patchRowChange(patchRowSize(original, row.attrs), row, table, original.tc, trackRow(row, table))
  const wasHeader = original.header ?? /<w:tblHeader\b(?![^>]*w:val="(?:0|false|off)")/.test(original.trPr)
  if (wasHeader === repeated) return trPr
  return property(trPr, 'trPr', 'tblHeader', repeated ? '<w:tblHeader/>' : '', 'tblCellSpacing|jc|hidden|ins|del')
}

// width – רוחב התא; בתא מקורי של Word הוא נכתב רק כשמידות הטבלה השתנו. face – המראה המחושב של תא בטבלה חדשה;
// reset – בטבלה מקורית, צורת הגבולות של כולה או הסגנון שלה השתנו
function cellProperties(
  cell,
  original,
  index,
  { continuation = false, width = '', face = null, reset = false, restyle = false, styled = false }
) {
  // "בלי רקע" נכתב במפורש בטבלה עם סגנון, כי אחרת הסגנון צובע
  const fillOf = value => (styled && value === 'transparent' ? 'auto' : color(value)),
    fill = fillOf(cell.attrs.background)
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
    if (restyle || !((!original.fills && !fill) || fillOf(prior) === fill))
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
function originalTable(original, table, sizes, restyle) {
  const at = original.pre.indexOf('<w:tblGrid')
  let pr = at < 0 ? original.pre : original.pre.slice(0, at),
    grid = at < 0 ? '' : original.pre.slice(at)
  if (!/^<w:tblPr/.test(pr)) return original.pre
  if (sizes) [pr, grid] = patchTableSize(pr, grid, sizes)
  pr = patchTableLook(pr, original, table, restyle)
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

const headsOf = original => {
  const at = original.rows.findIndex(row => !row.header)
  return at < 0 ? original.rows.length : at
}
// התא עם המראה המחושב שלו ככתוב בו, למקום שבו הסגנון של Word לא נותן אותו מראה
const painted = (cell, face) =>
  cell.type.create(
    {
      ...cell.attrs,
      edges: { ...cell.attrs.edges, ...face.lines },
      background: cell.attrs.background || face.fill || 'transparent'
    },
    cell.content
  )

/** @param {any} table @param {(node: any) => string} block @param {any} [original] הטבלה כפי שנקראה מקובץ Word
 * @param {boolean} [named] הסגנונות של רושם מוגדרים במסמך (docxtablelook.js lookStyles)
 * @param {Set<string> | null} [looks] במסמך Word פתוח: הסגנונות שהטבלאות מפנות אליהם, ונכתבים במלואם (docxtablestyle.js) */
export function writeTable(table, block, original = null, named = false, looks = null) {
  const style = looks && readLook(table.attrs.look),
    headings = tableHeaderCount(table)
  // הסגנון נכתב מחדש גם כשהכותרת או השורות זזו: בקובץ ישן המראה של כל חלק כתוב בתאים עצמם
  const restyle =
    !!original &&
    (!same(original.look, table.attrs.look) ||
      (!!original.face && !table.attrs.face) ||
      (!!style && (original.rebuilt || headsOf(original) !== headings || !same(original.borders, table.attrs.borders))))
  if (style && (restyle || !original)) looks?.add(style.look.id)
  // ל־Word יש שורת כותרת מעוצבת אחת, וקווים שנקבעו לכל הטבלה אינם גוברים בו על הקווים של חלקי הסגנון
  const paint = !!style && (!!table.attrs.borders || headings > 1)
  const sizes = !original || resized(original, table) ? tableSizes(table) : null
  const reset = restyle || (!!original && !same(original.borders, table.attrs.borders))
  const computed = original && !(restyle && paint) ? null : facesByPlace(table),
    faces = style && !paint ? () => ({ lines: {} }) : computed
  const shown = (cell, at) => (paint && computed ? painted(cell, computed(at)) : cell),
    styled = !!style
  let xml =
    '<w:tbl>' +
    (original
      ? originalTable(original, table, sizes, restyle)
      : newTableProps(table, sizes, named || !!style) + sizes.grid)
  // ProseMirror omits cells covered by a rowspan. Word requires an empty
  // continuation cell in the same grid position on every subsequent row.
  const spans = new Map()
  table.forEach((row, _, r) => {
    const source = original?.rows[r]
    xml +=
      '<w:tr>' +
      rowExceptions(source, reset, !!sizes) +
      rowProperties(
        row,
        r < headings || !!(source?.header && row.firstChild?.type.name === 'table_header'),
        source,
        table
      )
    let column = 0
    function continuations() {
      while (spans.has(column)) {
        const entry = spans.get(column),
          kept = source?.conts?.[column]
        // תא ההמשך של Word נשאר כמו שהיה, חוץ ממה שהשתנה בתא כולו
        if (kept)
          xml += kept.xml.replace(kept.tcPr, () =>
            cellProperties(
              shown(entry.cell, entry.at),
              { ...original.rows[entry.at[0]], cells: { [entry.at[1]]: kept.tcPr } },
              entry.at[1],
              {
                continuation: true,
                width: sizes?.cell(entry.cell) || '',
                reset,
                restyle,
                styled
              }
            )
          )
        else
          xml +=
            '<w:tc>' +
            cellProperties(shown(entry.cell, entry.at), null, 0, {
              continuation: true,
              styled,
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
        inner += block(style && !(paint && r && r < headings) ? p : inked(p, face))
      })
      // תא ב־Word חייב להסתיים בפסקה
      if (inner.endsWith('</w:tbl>')) inner += '<w:p/>'
      xml +=
        '<w:tc>' +
        cellProperties(shown(cell, [r, i]), source, i, {
          width: sizes?.cell(cell) || '',
          face,
          reset,
          restyle,
          styled
        }) +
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
