// @ts-check
// המראה של כל תא בטבלה: קווים, רקע ואותיות – לפי סגנון הטבלה, צורת הגבולות שלה, ומה שנקבע לתא עצמו (שגובר).
// מחושב פעם אחת לפי הרשת, ומשמש את העורך, את העימוד, את ייצוא HTML ואת הכתיבה ל־Word. כך פסים וכותרת נכונים גם
// בטבלה שנמשכת לעמוד הבא וגם כשיש תאים ממוזגים.
import { cleanPad, GRID_LINE, lineCss, readLine, SIDES } from './tableedges.js'
import { readLook } from './tablelooks.js'
import { tableHeaderCount } from './tableheaders.js'
import { wordFace } from './wordface.js'
import { TableGrid } from './tablegrid.js'

/** @typedef {import('./tablegrid.js').GridCell} GridCell
 * @typedef {{ lines: Record<string, string>, fill?: string, ink?: string, bold?: boolean }} CellFace
 *   lines – קו לכל צד (tableedges.js) */

// אילו קווים יש בכל צורת גבולות: מסגרת, לרוחב, לאורך; sides – הצדדים כשהם שונים מהמסגרת
const SHAPES = {
  all: { outer: 1, h: 1, v: 1 },
  outer: { outer: 1 },
  inner: { h: 1, v: 1 },
  horiz: { outer: 1, sides: 0, h: 1 },
  none: {}
}
export const SHAPE_KINDS = Object.keys(SHAPES)

/** @param {{ width: number, height: number }} grid @param {Omit<GridCell, 'node' | 'pos'>} cell @param {any} spec */
function shapeLines(grid, cell, spec, line = value => value || 'none') {
  const sides = spec.sides ?? spec.outer
  return {
    top: line(cell.row ? spec.h : spec.outer),
    start: line(cell.col ? spec.v : sides),
    bottom: line(cell.row + cell.rowspan < grid.height ? spec.h : spec.outer),
    end: line(cell.col + cell.colspan < grid.width ? spec.v : sides)
  }
}
/** הקווים של תא בטבלה שצורת הגבולות שלה היא kind */
export const kindLines = (grid, cell, kind) =>
  shapeLines(grid, cell, SHAPES[kind] || SHAPES.all, on => (on ? GRID_LINE : 'none'))

/** המראה שהסגנון נותן לתא. grid – הרשת, או רק הגודל שלה (לתמונה הקטנה בגלריה)
 * @param {{ width: number, height: number }} grid @param {Omit<GridCell, 'node' | 'pos'>} cell
 * @param {NonNullable<ReturnType<typeof readLook>>} style @param {number} heads @returns {CellFace} */
export function lookFace(grid, cell, { look, parts }, heads) {
  const { lines: spec } = look,
    lines = shapeLines(grid, cell, spec),
    end = cell.row + cell.rowspan,
    totals = parts.has('total') && grid.height > heads + 1 ? grid.height - 1 : grid.height
  const isHead = cell.row < heads,
    isTotal = end > totals
  if (heads && spec.under && heads < grid.height) {
    if (cell.row === heads) lines.top = spec.under
    if (end === heads) lines.bottom = spec.under
  }
  if (totals < grid.height && spec.over) {
    if (cell.row === totals) lines.top = spec.over
    if (end === totals) lines.bottom = spec.over
  }
  if (isHead) return { lines, ...look.header }
  if (isTotal) return { lines, ...look.total }
  const first = parts.has('first') && !cell.col,
    last = parts.has('last') && cell.col + cell.colspan === grid.width
  const shaded =
    (parts.has('rows') && (cell.row - heads) % 2 === 0) ||
    (parts.has('cols') && !first && !last && (cell.col - (parts.has('first') ? 1 : 0)) % 2 === 0)
  return { lines, fill: shaded ? look.band : undefined, bold: first || last || undefined }
}

export const facing = { top: 'bottom', bottom: 'top', start: 'end', end: 'start' }
/** התאים שנוגעים בתא מהצד הזה @param {TableGrid} grid @param {GridCell} cell @param {string} side @returns {GridCell[]} */
export function neighbours(grid, { row, col, rowspan, colspan }, side) {
  const across = side === 'top' || side === 'bottom',
    line = { top: row - 1, bottom: row + rowspan, start: col - 1, end: col + colspan }[side],
    found = new Set()
  for (let i = 0; i < (across ? colspan : rowspan); i++)
    found.add(across ? grid.at(line, col + i) : grid.at(row + i, line))
  found.delete(undefined)
  return [...found]
}

/** הקווים שמוצגים עכשיו מסביב לתאים שבמלבן ובתוכו. null – הקווים של אותו צד שונים זה מזה
 * @param {any} table @param {TableGrid} grid @param {import('./tablegrid.js').Rect} rect @returns {Record<string, string | null>} */
export function linesIn(table, grid, rect) {
  const faces = tableFaces(table, grid),
    /** @type {Record<string, string | null>} */ found = {}
  for (const cell of grid.within(rect)) {
    const lines = faces?.get(cell)?.lines || kindLines(grid, cell, table.attrs.borders)
    const { down = 'none', up = 'none' } = cell.node.attrs.edges || {}
    const seen = {
      [cell.row > rect.top ? 'h' : 'top']: lines.top,
      [cell.row + cell.rowspan < rect.bottom ? 'h' : 'bottom']: lines.bottom,
      [cell.col > rect.left ? 'v' : 'start']: lines.start,
      [cell.col + cell.colspan < rect.right ? 'v' : 'end']: lines.end,
      down,
      up
    }
    for (const [side, line] of Object.entries(seen)) found[side] = side in found && found[side] !== line ? null : line
  }
  return found
}

/** @param {any} table @param {TableGrid} [grid]
 * @returns {Map<GridCell, CellFace> | null} null – טבלה רגילה: בלי סגנון ובלי קווים שנקבעו לתאים */
export function tableFaces(table, grid = new TableGrid(table)) {
  const style = readLook(table.attrs.look),
    { borders } = table.attrs,
    given = !style && table.attrs.face ? wordFace(table.attrs.face, grid) : null
  if (!style && !given && !grid.cells.some(c => c.node.attrs.edges)) return null
  const heads = style?.parts.has('header') ? Math.max(1, tableHeaderCount(table)) : 0
  const areas = new Map(given && grid.cells.map(cell => [cell, given(cell)]))
  const faces = new Map()
  for (const cell of grid.cells) {
    const area = areas.get(cell),
      face = style ? lookFace(grid, cell, style, heads) : /** @type {CellFace} */ ({ ...area, lines: {} })
    if (borders || !style) face.lines = kindLines(grid, cell, borders)
    for (const side of SIDES) {
      const near = area && neighbours(grid, cell, side).map(c => areas.get(c).lines[facing[side]])
      const line = area?.lines[side] || near?.find(l => l && l !== 'none')
      if (line) face.lines[side] = line
      const own = cell.node.attrs.edges?.[side]
      if (own) face.lines[side] = own
      else {
        // קו שנקבע לתא השכן הוא הקו של שניהם. כששכנים שונים קבעו קווים שונים, כל אחד מהם מצייר את שלו
        const set = neighbours(grid, cell, side).map(c => c.node.attrs.edges?.[facing[side]])
        if (set.some(line => line)) face.lines[side] = set.every(line => line === set[0]) ? set[0] : 'none'
      }
    }
    faces.set(cell, face)
  }
  return faces
}

// תא בלי קו: קו עזר על המסך בלבד (הצבע ב־styles/03-editor.css)
const GUIDE = '1px dotted var(--ky-gridline, transparent)'
const diagonal = (corner, value) => {
  const line = readLine(value)
  return line
    ? `linear-gradient(to ${corner}, transparent calc(50% - ${line.width / 2}pt), ${line.color} calc(50% - ${line.width / 2}pt), ${line.color} calc(50% + ${line.width / 2}pt), transparent calc(50% + ${line.width / 2}pt))`
    : []
}
const mm = value => value + 'mm'

/** ה־CSS של כל תא, מלבד הרוחב. מוחזר רק כשיש לטבלה או לתאים מה להוסיף
 * @param {any} table @param {TableGrid} grid @returns {((cell: GridCell) => string) | null} */
export function faceCss(table, grid) {
  const faces = tableFaces(table, grid),
    pad = cleanPad(table.attrs.pad),
    ltr = table.attrs.dir === 'ltr'
  if (!faces && !pad && !ltr && !grid.cells.some(c => c.node.attrs.pad || c.node.attrs.turn)) return null
  /** @type {Record<string, string>} */
  const names = { top: 'top', bottom: 'bottom', start: ltr ? 'left' : 'right', end: ltr ? 'right' : 'left' }
  // קו העזר מוצג רק כשגם לשכן אין קו, כדי שלא יבוא במקומו
  const noLine = (cell, side) =>
    neighbours(grid, cell, side).some(c => faces?.get(c)?.lines[facing[side]] !== 'none') ? '0 none' : GUIDE
  return cell => {
    const { attrs, type } = cell.node,
      out = []
    const face = faces?.get(cell)
    if (face) {
      for (const side of SIDES) out.push(`border-${names[side]}: ${lineCss(face.lines[side]) || noLine(cell, side)}`)
      if (face.fill && !attrs.background) out.push('background-color: ' + face.fill)
      if (face.ink && (!attrs.background || table.attrs.face)) out.push('color: ' + face.ink)
      if (face.bold) out.push('font-weight: bold')
      else if (table.attrs.look && type.spec.tableRole === 'header_cell') out.push('font-weight: normal')
      const cross = [diagonal('bottom left', attrs.edges?.down), diagonal('bottom right', attrs.edges?.up)].flat()
      if (cross.length) out.push('background-image: ' + cross.join(', '), 'background-repeat: no-repeat')
    }
    const own = cleanPad(attrs.pad) || pad
    if (own) out.push(`padding: ${mm(own[0])} ${mm(own[ltr ? 3 : 1])} ${mm(own[2])} ${mm(own[ltr ? 1 : 3])}`)
    // סדר העמודות הוא של הטבלה; הטקסט בתאים נשאר בכיוון של החיבור
    if (ltr) out.push('direction: rtl')
    if (attrs.turn) out.push('writing-mode: ' + (attrs.turn === 'up' ? 'sideways-lr' : 'vertical-rl'))
    return out.join('; ')
  }
}
