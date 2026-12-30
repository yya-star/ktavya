// @ts-check
// מודל של טבלה כרשת: כל תא יודע באיזו שורה ועמודה הוא מתחיל וכמה הוא תופס, גם כשיש תאים ממוזגים.
// פעולות המבנה (הוספה, פיצול, העברה) משנות את הרשת, ו־build בונה ממנה טבלה חדשה. תא ושורה שלא השתנו נשארים אותו צומת.
import { newId } from '../util.js'
import { itemBelow } from './flatrows.js'
import { joinEdges, spreadEdges } from './gridedges.js'

/** @typedef {{ node: any, row: number, col: number, rowspan: number, colspan: number, pos: number }} GridCell
 *  pos – מקום התא מתחילת תוכן הטבלה; ‎-1 בתא חדש
 * @typedef {{ top: number, bottom: number, left: number, right: number }} Rect bottom ו־right אינם כלולים */

const span = value => Math.max(1, value || 1)
const isHead = node => node.type.spec.tableRole === 'header_cell'
const gcd = (a, b) => (b ? gcd(b, a % b) : a)

// העיצוב שתא חדש מקבל מהפסקה שבתא השכן; מזהה, מספור ומעבר עמוד נשארים אצל השכן
const PARA_LOOK = [
  'style',
  'align',
  'lastCenter',
  'dir',
  'font',
  'size',
  'lineHeight',
  'lineExact',
  'lineMin',
  'spaceBefore',
  'spaceAfter',
  'indent',
  'ctxSpace'
]
export const paragraphLook = paragraph => Object.fromEntries(PARA_LOOK.map(key => [key, paragraph?.attrs[key] ?? null]))
/** תוכן ריק לתא, בעיצוב הפסקה הראשונה של התא like. li – פריט ברשימה, כשהתא ממשיך עמודה ממוספרת */
export const blankContent = (like, li = null) =>
  like.type.schema.nodes.paragraph.create({ ...paragraphLook(like.firstChild), li, id: newId() })

export class TableGrid {
  /** @param {any} table */
  constructor(table) {
    this.table = table
    /** @type {{ attrs: any, node: any }[]} */
    this.rows = table.content.content.map(node => ({ attrs: node.attrs, node }))
    /** @type {GridCell[]} */
    this.cells = []
    this.width = 0
    /** @type {(GridCell | undefined)[][]} */
    this.map = this.rows.map(() => [])
    table.forEach((row, rowOffset, r) => {
      let col = 0
      row.forEach((node, offset) => {
        while (this.map[r][col]) col++
        const cell = {
          node,
          row: r,
          col,
          rowspan: Math.min(this.height - r, span(node.attrs.rowspan)),
          colspan: span(node.attrs.colspan),
          pos: rowOffset + 1 + offset
        }
        this.cells.push(cell)
        this.mark(cell)
        col += cell.colspan
      })
    })
    this.width = Math.max(0, ...this.map.map(row => row.length))
    /** רוחב כל עמודה בפיקסלים, או null @type {(number | null)[]} */
    this.widths = Array(this.width).fill(null)
    for (const { node, col, colspan } of this.cells)
      for (let i = 0; i < colspan; i++)
        if (node.attrs.colwidth?.[i] > 0) this.widths[col + i] ??= node.attrs.colwidth[i]
  }
  get height() {
    return this.rows.length
  }
  /** @param {GridCell} cell */
  mark(cell) {
    for (let r = cell.row; r < cell.row + cell.rowspan; r++)
      for (let c = cell.col; c < cell.col + cell.colspan; c++) this.map[r][c] = cell
  }
  // אחרי שינוי: המפה מחושבת מחדש
  changed() {
    this.map = this.rows.map(() => [])
    for (const cell of this.cells) this.mark(cell)
  }
  /** התא שתופס את המשבצת */
  at(row, col) {
    return this.map[row]?.[col]
  }
  /** התא שמתחיל במקום pos מתחילת תוכן הטבלה */
  cellAt(pos) {
    return this.cells.find(cell => cell.pos === pos)
  }
  /** @param {GridCell[]} cells @returns {Rect} */
  rectOf(cells) {
    const rect = { top: Infinity, left: Infinity, bottom: 0, right: 0 }
    for (const cell of cells) {
      rect.top = Math.min(rect.top, cell.row)
      rect.left = Math.min(rect.left, cell.col)
      rect.bottom = Math.max(rect.bottom, cell.row + cell.rowspan)
      rect.right = Math.max(rect.right, cell.col + cell.colspan)
    }
    return rect
  }
  /** התאים שנוגעים במלבן, לפי סדר הטבלה @param {Rect} rect */
  within(rect) {
    return this.cells.filter(
      c => c.row < rect.bottom && c.row + c.rowspan > rect.top && c.col < rect.right && c.col + c.colspan > rect.left
    )
  }
  /** המלבן אחרי שהתרחב עד שאף תא ממוזג לא יוצא ממנו @param {Rect} rect */
  whole(rect) {
    for (;;) {
      const next = this.rectOf(this.within(rect))
      if (['top', 'left', 'bottom', 'right'].every(side => next[side] === rect[side])) return rect
      rect = next
    }
  }
  /** האם תא ממוזג לגובה חוצה את הקו שמעל השורה */
  crossesRow(row) {
    return this.cells.some(c => c.row < row && c.row + c.rowspan > row)
  }
  crossesCol(col) {
    return this.cells.some(c => c.col < col && c.col + c.colspan > col)
  }
  /** תא ריק בעיצוב של like @returns {GridCell} */
  blank(like, place, type = like.node.type, li = null) {
    const node = type.create({ ...like.node.attrs, rowspan: 1, colspan: 1 }, blankContent(like.node, li))
    return { node, rowspan: 1, colspan: 1, pos: -1, ...place }
  }

  /** שורות חדשות לפני השורה at, בעיצוב השורה like. שורה שמתווספת מתחת לכותרת היא שורה רגילה */
  insertRows(at, count, like) {
    const heading = like < at && this.map[like].every(c => c && isHead(c.node))
    const below = heading ? this.map[at] : null
    const models = [...new Set(this.map[like])].filter(c => c && !(c.row < at && c.row + c.rowspan > at))
    const typeOf = c => (heading ? below?.[c.col]?.node.type || this.table.type.schema.nodes.table_cell : c.node.type)
    const added = models.flatMap(c => {
      const made = Array.from({ length: count }, (_, i) =>
        this.blank(c, { row: at + i, col: c.col, colspan: c.colspan }, typeOf(c), like < at ? itemBelow(c.node) : null)
      )
      const ends = { top: !c.row, bottom: c.row + c.rowspan === this.height }
      if (like < at) spreadEdges(c, made, ['top', 'bottom'], { away: ends.top, toward: ends.bottom })
      else spreadEdges(c, made.reverse(), ['bottom', 'top'], { away: ends.bottom, toward: ends.top })
      return made
    })
    for (const c of this.cells) {
      if (c.row >= at) c.row += count
      else if (c.row + c.rowspan > at) c.rowspan += count
    }
    this.cells.push(...added)
    this.rows.splice(at, 0, ...Array.from({ length: count }, () => ({ attrs: this.rows[like].attrs, node: null })))
    this.changed()
  }
  /** עמודות חדשות לפני העמודה at, בעיצוב וברוחב של העמודה like. הטבלה שומרת על הרוחב הכולל שלה */
  insertColumns(at, count, like) {
    const models = [...new Set(this.map.map(row => row[like]))].filter(
      c => c && !(c.col < at && c.col + c.colspan > at)
    )
    const added = models.flatMap(c => {
      const made = Array.from({ length: count }, (_, i) =>
        this.blank(c, { row: c.row, col: at + i, rowspan: c.rowspan })
      )
      const ends = { start: !c.col, end: c.col + c.colspan === this.width }
      if (like < at) spreadEdges(c, made, ['start', 'end'], { away: ends.start, toward: ends.end })
      else spreadEdges(c, made.reverse(), ['end', 'start'], { away: ends.end, toward: ends.start })
      return made
    })
    for (const c of this.cells) {
      if (c.col >= at) c.col += count
      else if (c.col + c.colspan > at) c.colspan += count
    }
    this.cells.push(...added)
    const total = sum(this.widths)
    this.widths.splice(at, 0, ...Array(count).fill(this.widths[like]))
    if (this.widths.every(w => w)) this.widths = scaled(this.widths, total)
    this.width += count
    this.changed()
  }
  /** עמודה אחת של הרשת נחלקת ל־parts; תאים אחרים שתופסים אותה רק מתרחבים */
  splitColumn(col, parts) {
    for (const c of this.cells) {
      if (c.col > col) c.col += parts - 1
      else if (c.col + c.colspan > col) c.colspan += parts - 1
    }
    const width = this.widths[col]
    this.widths.splice(col, 1, ...Array(parts).fill(width && width / parts))
    this.width += parts - 1
    this.changed()
  }
  splitRow(row, parts) {
    for (const c of this.cells) {
      if (c.row > row) c.row += parts - 1
      else if (c.row + c.rowspan > row) c.rowspan += parts - 1
    }
    const { attrs } = this.rows[row],
      height = attrs.height && Math.round((attrs.height / parts) * 100) / 100
    this.rows.splice(row, 1, ...Array.from({ length: parts }, () => ({ attrs: { ...attrs, height }, node: null })))
    this.changed()
  }
  /** פיצול תא לעמודות ולשורות. התוכן נשאר בחלק הראשון @param {GridCell} cell */
  splitCell(cell, columns, rows) {
    // כל עמודה שהתא תופס נחלקת באותה מידה, כדי שהחלקים יהיו שווים
    const each = columns / gcd(cell.colspan, columns)
    if (each > 1) for (let i = cell.colspan - 1, at = cell.col; i >= 0; i--) this.splitColumn(at + i, each)
    if (rows > cell.rowspan) this.splitRow(cell.row + cell.rowspan - 1, rows - cell.rowspan + 1)
    const wide = cell.colspan / columns,
      tall = Math.floor(cell.rowspan / rows),
      rest = cell.rowspan % rows,
      first = { rowspan: tall + (rest ? 1 : 0), colspan: wide }
    for (let r = 0, row = cell.row; r < rows; r++) {
      const rowspan = tall + (r < rest ? 1 : 0)
      for (let c = 0; c < columns; c++)
        if (r || c) this.cells.push(this.blank(cell, { row, col: cell.col + c * wide, rowspan, colspan: wide }))
      row += rowspan
    }
    Object.assign(cell, first)
    this.changed()
  }
  /** מיזוג כל התאים שבמלבן לתא הראשון; התוכן של כולם נשאר, תא אחרי תא @param {Rect} rect */
  mergeCells(rect) {
    const inside = this.within(rect),
      [first, ...others] = inside
    const full = inside.flatMap(c => c.node.content.content).filter(p => p.content.size)
    first.node = first.node.type.create(
      { ...first.node.attrs, edges: joinEdges(first, inside.at(-1)) },
      full.length ? full : first.node.content
    )
    Object.assign(first, { rowspan: rect.bottom - rect.top, colspan: rect.right - rect.left })
    this.cells = this.cells.filter(c => !others.includes(c))
    this.changed()
    return first
  }
  /** מחיקת התאים שבמלבן: תוכן התאים שאחריהם בשורה (או מתחתיהם, כש־up) תופס את מקומם, ובסוף נשארים תאים ריקים.
   * false – תא ממוזג בדרך @param {Rect} rect @param {boolean} up */
  closeUp(rect, up) {
    const area = up ? { ...rect, bottom: this.height } : { ...rect, right: this.width }
    if (this.within(area).some(c => c.rowspan > 1 || c.colspan > 1)) return false
    const skip = up ? rect.bottom - rect.top : rect.right - rect.left
    for (let r = area.top; r < area.bottom; r++)
      for (let c = area.left; c < area.right; c++) {
        const cell = /** @type {GridCell} */ (this.at(r, c)),
          next = up ? this.at(r + skip, c) : this.at(r, c + skip)
        cell.node = next ? cell.node.type.create(next.node.attrs, next.node.content) : this.blank(cell, {}).node
      }
    return true
  }
  /** העברת השורות של rect שורה אחת למעלה (‎-1) או למטה (1). שורות שתא ממוזג מחבר ביניהן עוברות יחד. false – אין לאן */
  moveRows(rect, dir) {
    const cross = row => this.crossesRow(row)
    const order = moved(rect.top, rect.bottom, dir, this.height, cross)
    if (!order) return false
    for (const c of this.cells) c.row = order.indexOf(c.row)
    this.rows = order.map(i => this.rows[i])
    this.changed()
    return true
  }
  moveColumns(rect, dir) {
    const order = moved(rect.left, rect.right, dir, this.width, col => this.crossesCol(col))
    if (!order) return false
    for (const c of this.cells) c.col = order.indexOf(c.col)
    this.widths = order.map(i => this.widths[i])
    this.changed()
    return true
  }
  /** שתי טבלאות: עד השורה at, וממנה והלאה */
  cut(at) {
    return [this.table.content.cutByIndex(0, at), this.table.content.cutByIndex(at, this.height)].map(rows =>
      this.table.type.create(this.table.attrs, rows)
    )
  }

  /** הטבלה החדשה, והמקום של כל תא מתחילת תוכן הטבלה
   * @returns {{ table: any, places: Map<GridCell, number> }} */
  build() {
    const { table_row } = this.table.type.schema.nodes
    const lines = this.rows.map(() => /** @type {GridCell[]} */ ([]))
    for (const cell of this.cells) lines[cell.row].push(cell)
    const places = new Map()
    let at = 0
    const rows = lines.map((line, r) => {
      const { attrs, node } = this.rows[r]
      let offset = at + 1
      const cells = line
        .sort((a, b) => a.col - b.col)
        .map(cell => {
          const made = this.nodeOf(cell)
          places.set(cell, offset)
          offset += made.nodeSize
          return made
        })
      at = offset + 1
      const same = node?.childCount === cells.length && cells.every((c, i) => c === node.child(i))
      return same && node.attrs === attrs ? node : table_row.create(attrs, cells)
    })
    return { table: this.table.type.create(this.table.attrs, rows), places }
  }
  nodeOf({ node, col, colspan, rowspan }) {
    const own = this.widths.slice(col, col + colspan)
    const colwidth = own.some(w => w) ? own.map(w => Math.round(w || 0)) : null
    const same =
      node.attrs.colspan === colspan &&
      node.attrs.rowspan === rowspan &&
      JSON.stringify(node.attrs.colwidth) === JSON.stringify(colwidth)
    return same ? node : node.type.create({ ...node.attrs, colspan, rowspan, colwidth }, node.content)
  }
}

const sum = widths => widths.reduce((a, b) => a + (b || 0), 0)
/** רוחב העמודות אחרי התאמה לרוחב כולל, באותם יחסים */
export const scaled = (widths, total) => {
  const now = sum(widths)
  return now ? widths.map(w => (w * total) / now) : widths
}

// הסדר החדש אחרי העברת [from, to) מקום אחד: מקום → המקום הקודם. cross(i) – הגבול שלפני i נמצא בתוך תא ממוזג
function moved(from, to, dir, size, cross) {
  while (from > 0 && cross(from)) from--
  while (to < size && cross(to)) to++
  if (dir < 0 ? from === 0 : to === size) return null
  let edge = dir < 0 ? from - 1 : to + 1
  while (edge > 0 && edge < size && cross(edge)) edge += dir
  const all = Array.from({ length: size }, (_, i) => i)
  const [a, b, c] = dir < 0 ? [edge, from, to] : [from, to, edge]
  return [...all.slice(0, a), ...all.slice(b, c), ...all.slice(a, b), ...all.slice(c)]
}

/** השורות שתא ממוזג לגובה מחבר אותן לשורה שמעליהן @returns {Set<number>} */
export function joinedRows(table) {
  const joined = new Set()
  table.forEach((row, _, r) =>
    row.forEach(cell => {
      for (let i = 1; i < (cell.attrs.rowspan || 1); i++) joined.add(r + i)
    })
  )
  return joined
}
