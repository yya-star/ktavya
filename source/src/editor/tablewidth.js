// הטבלה בעורך: מציג את העיצוב של התאים ואת הרוחב שלהם (doc/tablesize.js), ומאפשר לגרור את קו העמודה (כמו ב־Word – קו מנחה בזמן הגרירה,
// והרוחב נקבע בשחרור). בגרירה הראשונה כל העמודות מקבלות את הרוחב שהן תופסות עכשיו, כדי שהטבלה לא תשנה צורה.
import { Plugin } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { allWidths } from '../doc/tablewidths.js'
import { tableStyles } from '../doc/tablesize.js'
import { TableGrid } from '../doc/tablegrid.js'
import { el } from '../util.js'
import { carryDecos, quickChildren } from './carrydecos.js'

const EDGE = 4
const MIN = 24

/** @param {import('prosemirror-model').Node} doc @param {number} [from] @param {number} [to] */
function decorations(doc, from = 0, to = doc.content.size) {
  /** @type {Decoration[]} */
  const decos = []
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.spec.tableRole !== 'table') return true
    const { table, rows } = tableStyles(node)
    if (table) decos.push(Decoration.node(pos, pos + node.nodeSize, { style: table }))
    if (rows)
      node.forEach((row, rowOffset, r) =>
        row.forEach((cell, offset, i) => {
          const from = pos + 2 + rowOffset + offset
          if (rows[r][i]) decos.push(Decoration.node(from, from + cell.nodeSize, { style: rows[r][i] }))
        })
      )
    // תצוגת הדפים מוסיפה לתא ממוזג שורות (pagewrite/spanrows.js). כשהתוספת יורדת העורך מוחק את המאפיין מהתא, אלא אם
    // הערך שלו עצמו מסומן כאן
    node.forEach((row, rowOffset) =>
      row.forEach((cell, offset) => {
        const from = pos + 2 + rowOffset + offset,
          { rowspan } = cell.attrs
        if (rowspan > 1) decos.push(Decoration.node(from, from + cell.nodeSize, { rowspan: String(rowspan) }))
      })
    )
    return false
  })
  return decos
}

/** האם העמודה הראשונה בטבלה היא הימנית @param {Element} cell */
export const isRtl = cell => getComputedStyle(cell.closest('table')).direction === 'rtl'

/** התא שקו הסוף שלו (בכיוון הטבלה) נמצא ליד העכבר */
function edgeCell(view, e) {
  const cell = e.target instanceof Element ? e.target.closest('td, th') : null
  if (!cell || !view.dom.contains(cell)) return null
  const r = cell.getBoundingClientRect()
  const rtl = isRtl(cell)
  const edge = rtl ? r.left : r.right
  return Math.abs(e.clientX - edge) <= EDGE ? { cell, rtl } : null
}

/** המקומות במסמך של התא שב־DOM, של השורה ושל הטבלה */
export function cellPlace(view, dom) {
  const $p = view.state.doc.resolve(view.posAtDOM(dom, 0))
  for (let d = $p.depth; d > 0; d--) {
    const role = $p.node(d).type.spec.tableRole
    if (role === 'cell' || role === 'header_cell')
      return { cell: $p.before(d), row: $p.before(d - 1), table: $p.before(d - 2) }
  }
  return null
}

function startDrag(view, hit, e) {
  const where = cellPlace(view, hit.cell)
  if (!where) return false
  const grid = new TableGrid(view.state.doc.nodeAt(where.table))
  const cell = grid.cellAt(where.cell - where.table - 1)
  if (!cell) return false
  const column = cell.col + cell.colspan - 1
  const widths = shownWidths(view, where.table)
  const guide = el('div', { class: 'col-resize-guide' })
  const tableRect = hit.cell.closest('table').getBoundingClientRect()
  Object.assign(guide.style, { top: tableRect.top + 'px', height: tableRect.height + 'px', left: e.clientX + 'px' })
  document.body.append(guide)
  const startX = e.clientX
  const move = ev => (guide.style.left = ev.clientX + 'px')
  const up = ev => {
    document.removeEventListener('mousemove', move, true)
    document.removeEventListener('mouseup', up, true)
    guide.remove()
    const delta = (hit.rtl ? startX - ev.clientX : ev.clientX - startX) / zoomOf(hit.cell)
    if (Math.abs(delta) < 2) return
    setWidths(view, where.table, movedEdge(widths, column, delta))
  }
  document.addEventListener('mousemove', move, true)
  document.addEventListener('mouseup', up, true)
  return true
}

/** רוחב העמודות אחרי הזזת הקו שבסוף העמודה. קו בין שתי עמודות – הרוחב עובר מהשכנה (הטבלה שומרת על רוחבה, כמו ב־Word);
 * הקו האחרון משנה את רוחב הטבלה */
export function movedEdge(widths, column, delta) {
  const next = column + 1 < widths.length ? column + 1 : -1
  let d = Math.max(MIN - widths[column], delta)
  if (next >= 0) d = Math.min(widths[next] - MIN, d)
  return widths.map((w, i) => (i === column ? w + d : i === next ? w - d : w))
}

/** הרוחב של כל עמודה כמו שהיא מוצגת עכשיו, בפיקסלים של הדף (בלי הגדלת התצוגה). sizeOf – הרוחב של תא, לפי המקום שלו במסמך */
export function shownWidths(view, tablePos, sizeOf = pos => view.nodeDOM(pos).offsetWidth) {
  const grid = new TableGrid(view.state.doc.nodeAt(tablePos))
  if (allWidths(grid.widths) && grid.table.attrs.fit !== 'window') return grid.widths
  const widths = Array(grid.width).fill(null)
  // קודם לפי תאים שאינם ממוזגים; עמודה שכולה בתוך תאים ממוזגים – חלוקה שווה של מה שנשאר בתא
  for (const cell of [...grid.cells].sort((a, b) => a.colspan - b.colspan)) {
    const own = Array.from({ length: cell.colspan }, (_, i) => cell.col + i),
      open = own.filter(i => widths[i] === null)
    if (!open.length) continue
    const size = sizeOf(tablePos + 1 + cell.pos)
    const rest = size - own.reduce((sum, i) => sum + (widths[i] || 0), 0)
    for (const i of open) widths[i] = Math.max(1, Math.round(rest / open.length))
  }
  return widths
}
/** כמה התצוגה מוגדלת */
export const zoomOf = dom => (dom.offsetWidth ? dom.getBoundingClientRect().width / dom.offsetWidth : 1)

/** קובע את רוחב העמודות של הטבלה במיקום tablePos (מערך פיקסלים לכל עמודה), בלי לשלוח את השינוי */
export function widthsStep(tr, tablePos, widths) {
  const grid = new TableGrid(tr.doc.nodeAt(tablePos))
  for (const { node, col, colspan, pos } of grid.cells) {
    const colwidth = widths && widths.slice(col, col + colspan).map(w => Math.round(w))
    if (JSON.stringify(colwidth) !== JSON.stringify(node.attrs.colwidth))
      tr.setNodeMarkup(tablePos + 1 + pos, null, { ...node.attrs, colwidth })
  }
  return tr
}
/** גרירה או מספר קובעים רוחב קבוע, ולכן טבלה שהתאימה את עצמה לתוכן מפסיקה */
export function setWidths(view, tablePos, widths) {
  const tr = widthsStep(view.state.tr, tablePos, widths)
  const table = tr.doc.nodeAt(tablePos)
  if (table.attrs.fit === 'contents') tr.setNodeMarkup(tablePos, null, { ...table.attrs, fit: null })
  if (tr.docChanged) view.dispatch(tr.setMeta('closeHistory$', true))
  return tr.docChanged
}

export const tableWidthPlugin = new Plugin({
  state: {
    init: (_, state) => DecorationSet.create(state.doc, decorations(state.doc)),
    apply: (tr, old) =>
      tr.docChanged ? carryDecos(old, tr.before, tr.doc, (from, to) => decorations(tr.doc, from, to)) : old
  },
  props: {
    decorations(state) {
      return quickChildren(this.getState(state))
    },
    handleDOMEvents: {
      mousemove(view, e) {
        if (e.buttons) return false
        view.dom.classList.toggle('col-resize-hover', !!edgeCell(view, e))
        return false
      },
      mouseleave(view) {
        view.dom.classList.remove('col-resize-hover')
        return false
      },
      mousedown(view, e) {
        if (e.button !== 0 || !view.editable) return false
        const hit = edgeCell(view, e)
        if (!hit || !startDrag(view, hit, e)) return false
        e.preventDefault()
        return true
      }
    }
  }
})
