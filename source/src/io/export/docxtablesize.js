// מידות הטבלה ב־Word: רוחב הטבלה והעמודות, התאמה אוטומטית, גובה שורה ומעבר עמוד בתוך שורה.
// כותב לטבלה חדשה, ומעדכן בטבלה שנפתחה מ־Word רק מה שהשתנה
import { columnWidths, allWidths, TWIPS_PER_PX } from '../../doc/tablewidths.js'
import { contentWidths } from '../../doc/tablesize.js'
import { property } from './docxprops.js'
import { TWIPS_PER_MM } from '../ooxml.js'

const EMPTY_GRID = 9000 // רוחב הרשת כשאין רוחב לעמודות, ב־twips
const add = list => list.reduce((a, b) => a + b, 0)

// מה שבא אחרי כל מאפיין, לפי הסדר ש־Word דורש
const AFTER_LAYOUT = 'tblCellMar|tblLook|tblCaption|tblDescription'
const AFTER_TABLE_WIDTH = 'jc|tblCellSpacing|tblInd|tblBorders|shd|tblLayout|' + AFTER_LAYOUT
const AFTER_CELL_WIDTH =
  'gridSpan|hMerge|vMerge|tcBorders|shd|noWrap|tcMar|textDirection|tcFitText|vAlign|hideMark|cellIns|cellDel|cellMerge'
const AFTER_HEIGHT = 'tblHeader|tblCellSpacing|jc|hidden|ins|del'

/** הרוחב של הטבלה, של הרשת ושל כל תא */
export function tableSizes(table) {
  const { fit } = table.attrs,
    widths = columnWidths(table),
    known = allWidths(widths),
    contents = fit === 'contents'
  const grid = contents || known ? (contents ? contentWidths(table) : widths) : null
  const columns = grid
    ? grid.map(w => Math.round(w * TWIPS_PER_PX))
    : widths.map(() => Math.round(EMPTY_GRID / widths.length))
  const total = add(columns)
  const size = (value, type) => ` w:w="${value}" w:type="${type}"/>`
  const wide = contents ? size(0, 'auto') : known && fit !== 'window' ? size(total, 'dxa') : size(5000, 'pct')
  return {
    width: '<w:tblW' + wide,
    layout: contents || known ? `<w:tblLayout w:type="${contents ? 'autofit' : 'fixed'}"/>` : '',
    grid: `<w:tblGrid>${columns.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`,
    cell({ attrs: { colwidth } }) {
      if (contents) return '<w:tcW' + size(0, 'auto')
      if (!colwidth || !allWidths(colwidth)) return ''
      const own = add(colwidth) * TWIPS_PER_PX
      return (
        '<w:tcW' +
        (known && fit === 'window' ? size(Math.round((own * 5000) / total), 'pct') : size(Math.round(own), 'dxa'))
      )
    }
  }
}

/** האם המידות של טבלה מ־Word השתנו ברושם. בטיוטה ישנה המידות המקוריות לא נרשמו, ולכן היא נשארת כמו שהייתה */
export function resized(original, table) {
  if (original.widths === undefined) return false
  const widths = columnWidths(table)
  return (
    (original.fit ?? null) !== table.attrs.fit ||
    JSON.stringify(original.widths) !== JSON.stringify(widths.some(w => w) ? widths : null)
  )
}
/** @param {string} pr tblPr @param {string} grid tblGrid */
export function patchTableSize(pr, grid, sizes) {
  const props = property(
    property(pr, 'tblPr', 'tblW', sizes.width, AFTER_TABLE_WIDTH),
    'tblPr',
    'tblLayout',
    sizes.layout,
    AFTER_LAYOUT
  )
  return [props, grid.replace(/<w:tblGrid\b[\s\S]*<\/w:tblGrid>/, sizes.grid)]
}
export const patchCellWidth = (tcPr, width) => property(tcPr, 'tcPr', 'tcW', width, AFTER_CELL_WIDTH)

const rowHeight = ({ height, rule }) =>
  height
    ? `<w:trHeight w:val="${Math.round(height * TWIPS_PER_MM)}" w:hRule="${rule === 'exact' ? 'exact' : 'atLeast'}"/>`
    : ''
const rowBreak = ({ split }) => (split ? '' : '<w:cantSplit/>')
export const rowSize = attrs => rowBreak(attrs) + rowHeight(attrs)

export function patchRowSize({ trPr, size }, attrs) {
  if (!size) return trPr
  let xml = trPr
  if (!size.split !== !attrs.split)
    xml = property(xml, 'trPr', 'cantSplit', rowBreak(attrs), 'trHeight|' + AFTER_HEIGHT)
  if (rowHeight(size) !== rowHeight(attrs)) xml = property(xml, 'trPr', 'trHeight', rowHeight(attrs), AFTER_HEIGHT)
  return xml
}
