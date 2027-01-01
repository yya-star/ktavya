// @ts-check
// מידות של טבלת Word: התאמת הרוחב, רוחב העמודות, גובה השורות, מעבר עמוד בתוך שורה, ותאים ממוזגים לגובה
import { cleanHeight } from '../../doc/tablesize.js'
import { TWIPS_PER_PX } from '../../doc/tablewidths.js'
import { attr, child, isOn, word } from './parts.js'
import { TWIPS_PER_MM } from '../ooxml.js'

const cellWidth = cell => child(child(cell, 'tcPr'), 'tcW')

/** @param {Element} table @param {Element[][]} grid התאים בכל שורה @param {number} columns
 * @returns {{ fit: string | null, widths: number[] | null }} widths – רוחב כל עמודה בפיקסלים */
export function readTableWidth(table, grid, columns) {
  const props = child(table, 'tblPr'),
    width = child(props, 'tblW'),
    type = attr(width, 'type') || 'auto',
    size = attr(width, 'w') || ''
  const fixed = attr(child(props, 'tblLayout'), 'type') === 'fixed'
  // הרוחב נקבע לפי התוכן רק כשאין רוחב מבוקש לטבלה ולאף תא
  const free = cell => !(Number(attr(cellWidth(cell), 'w')) > 0) || attr(cellWidth(cell), 'type') === 'auto'
  if (!fixed && type === 'auto' && grid.flat().every(free)) return { fit: 'contents', widths: null }
  const widths = Array.from(child(table, 'tblGrid')?.children || [])
    .filter(n => word(n, 'gridCol'))
    .map(n => Math.round((Number(attr(n, 'w')) || 0) / TWIPS_PER_PX))
  const known = widths.length === columns && widths.every(w => w > 0)
  const full = type === 'pct' && (size === '5000' || size === '100%')
  // כל הרוחב בעמודות שוות הוא טבלה רגילה של רושם, בלי מידות
  if (full && known && Math.max(...widths) - Math.min(...widths) <= 1) return { fit: null, widths: null }
  return { fit: full ? 'window' : null, widths: known ? widths : null }
}

/** מאפייני השורה @param {Element} row */
export function readRowSize(row) {
  const props = child(row, 'trPr'),
    tall = child(props, 'trHeight'),
    height = cleanHeight(Number(attr(tall, 'val')) / TWIPS_PER_MM)
  return {
    height,
    rule: height && attr(tall, 'hRule') === 'exact' ? 'exact' : null,
    split: !isOn(child(props, 'cantSplit'))
  }
}

// הקו התחתון של תא ממוזג כתוב ב־Word בחלק האחרון שלו
const tallCell = (node, rowspan, last) =>
  node.type.create(
    { ...node.attrs, rowspan, edges: { ...node.attrs.edges, bottom: last.attrs.edges?.bottom } },
    node.content
  )

/** תאים ממוזגים לגובה: תא ההמשך הריק (follows) מצטרף לתא שמעליו. שורה שכל תאיה המשך נשארת כמו שהיא,
 * חוץ ממסמך Word פתוח (all), שבו כל תא נכתב חזרה למקומו
 * @param {{ node: any, follows: boolean }[][]} rows @param {boolean} [all]
 * @returns {{ node: any, index: number }[][]} התאים שנשארו בכל שורה, והמקום שהיה לכל אחד בה */
export function joinVertical(rows, all = false) {
  /** @type {Map<number, any>} */
  let open = new Map()
  return rows
    .map(cells => {
      const next = new Map(),
        whole = !all && cells.every(c => c.follows)
      let col = 0
      const left = []
      for (const [index, { node, follows }] of cells.entries()) {
        const above = open.get(col),
          joins = follows && !whole && above?.span === node.attrs.colspan
        const cell = joins ? above : { node, index, span: node.attrs.colspan, rows: 0 }
        cell.rows++
        cell.last = node
        if (!joins) left.push(cell)
        next.set(col, cell)
        col += node.attrs.colspan
      }
      open = next
      return left
    })
    .map(cells =>
      cells.map(({ node, index, rows, last }) => ({ node: rows > 1 ? tallCell(node, rows, last) : node, index }))
    )
}
