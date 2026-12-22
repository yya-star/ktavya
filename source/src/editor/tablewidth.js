// רוחב עמודות בעורך: מציג את colwidth של התאים, ומאפשר לגרור את קו העמודה (כמו ב־Word – קו מנחה בזמן הגרירה,
// והרוחב נקבע בשחרור). בגרירה הראשונה כל העמודות מקבלות את הרוחב שהן תופסות עכשיו, כדי שהטבלה לא תשנה צורה.
import { Plugin } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { columnWidths, allWidths, cellColumns } from '../doc/tablewidths.js'
import { el } from '../util.js'

const EDGE = 4
const MIN = 24

function decorations(doc) {
  const decos = []
  doc.descendants((node, pos) => {
    if (node.type.spec.tableRole !== 'table') return true
    const widths = columnWidths(node)
    if (!widths.some(w => w > 0)) return false
    if (allWidths(widths)) {
      const total = widths.reduce((a, b) => a + b, 0)
      decos.push(Decoration.node(pos, pos + node.nodeSize, { style: `table-layout: fixed; width: ${total}px` }))
    }
    node.forEach((row, rowOffset) => {
      const cols = cellColumns(row)
      row.forEach((cell, cellOffset, i) => {
        const span = Math.max(1, cell.attrs.colspan || 1)
        const own = widths.slice(cols[i], cols[i] + span)
        if (!own.every(w => w > 0)) return
        const at = pos + 1 + rowOffset + 1 + cellOffset
        decos.push(Decoration.node(at, at + cell.nodeSize, { style: `width: ${own.reduce((a, b) => a + b, 0)}px` }))
      })
    })
    return false
  })
  return DecorationSet.create(doc, decos)
}

/** התא שקו הסוף שלו (בכיוון הטבלה) נמצא ליד העכבר */
function edgeCell(view, e) {
  const cell = e.target instanceof Element ? e.target.closest('td, th') : null
  if (!cell || !view.dom.contains(cell)) return null
  const r = cell.getBoundingClientRect()
  const rtl = getComputedStyle(cell).direction === 'rtl'
  const edge = rtl ? r.left : r.right
  return Math.abs(e.clientX - edge) <= EDGE ? { cell, rtl } : null
}

function cellPos(view, dom) {
  const $p = view.state.doc.resolve(view.posAtDOM(dom, 0))
  for (let d = $p.depth; d > 0; d--) {
    const role = $p.node(d).type.spec.tableRole
    if (role === 'cell' || role === 'header_cell')
      return { cell: $p.before(d), row: $p.before(d - 1), table: $p.before(d - 2) }
  }
  return null
}

function startDrag(view, hit, e) {
  const where = cellPos(view, hit.cell)
  if (!where) return false
  const { doc } = view.state
  const table = doc.nodeAt(where.table)
  const row = doc.nodeAt(where.row)
  const index = (() => {
    let i = 0,
      found = -1
    row.forEach((c, offset) => {
      if (where.row + 1 + offset === where.cell) found = i
      i++
    })
    return found
  })()
  const cols = cellColumns(row)
  const span = Math.max(1, row.child(index).attrs.colspan || 1)
  const column = cols[index] + span - 1
  // הרוחב הנוכחי של כל עמודה – לפי התאים בשורה הזו בעורך
  const dom = hit.cell.parentElement
  const now = []
  ;[...dom.children].forEach((td, i) => {
    const s = Math.max(1, row.child(i)?.attrs.colspan || 1)
    const w = td.getBoundingClientRect().width / s
    for (let k = 0; k < s; k++) now[cols[i] + k] = Math.round(w)
  })
  const known = columnWidths(table)
  const widths = now.map((w, i) => known[i] || w)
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
    const delta = hit.rtl ? startX - ev.clientX : ev.clientX - startX
    if (Math.abs(delta) < 2) return
    // קו בין שתי עמודות – הרוחב עובר מהשכנה (הטבלה שומרת על רוחבה, כמו ב־Word); הקו האחרון משנה את רוחב הטבלה
    const next = column + 1 < widths.length ? column + 1 : -1
    let d = Math.max(MIN - widths[column], delta)
    if (next >= 0) d = Math.min(widths[next] - MIN, d)
    widths[column] += d
    if (next >= 0) widths[next] -= d
    setWidths(view, where.table, widths)
  }
  document.addEventListener('mousemove', move, true)
  document.addEventListener('mouseup', up, true)
  return true
}

/** קובע את רוחב העמודות של הטבלה במיקום tablePos (מערך פיקסלים לכל עמודה) */
export function setWidths(view, tablePos, widths) {
  const { state } = view
  const table = state.doc.nodeAt(tablePos)
  const tr = state.tr
  table.forEach((row, rowOffset) => {
    const cols = cellColumns(row)
    row.forEach((cell, cellOffset, i) => {
      const span = Math.max(1, cell.attrs.colspan || 1)
      const colwidth = widths.slice(cols[i], cols[i] + span).map(w => Math.round(w))
      const at = tablePos + 1 + rowOffset + 1 + cellOffset
      if (JSON.stringify(colwidth) !== JSON.stringify(cell.attrs.colwidth))
        tr.setNodeMarkup(at, null, { ...cell.attrs, colwidth })
    })
  })
  if (tr.docChanged) view.dispatch(tr)
  return tr.docChanged
}

export const tableWidthPlugin = new Plugin({
  state: {
    init: (_, state) => decorations(state.doc),
    apply: (tr, old) => (tr.docChanged ? decorations(tr.doc) : old)
  },
  props: {
    decorations(state) {
      return this.getState(state)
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
