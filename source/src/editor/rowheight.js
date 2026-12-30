// @ts-check
// גובה שורה בטבלה: גרירת הקו שמתחת לשורה (כמו ב־Word – קו מנחה בזמן הגרירה, והגובה נקבע בשחרור).
import { Plugin } from 'prosemirror-state'
import { cleanHeight } from '../doc/tablesize.js'
import { TableGrid } from '../doc/tablegrid.js'
import { el, MM } from '../util.js'
import { cellPlace, zoomOf } from './tablewidth.js'

const EDGE = 3

/** שינוי מאפיינים של שורות בטבלה @param {any} tr @param {number} tablePos @param {number[]} rows @param {any} attrs */
export function rowsStep(tr, tablePos, rows, attrs) {
  tr.doc.nodeAt(tablePos).forEach((row, offset, i) => {
    if (!rows.includes(i)) return
    if (Object.entries(attrs).some(([key, value]) => row.attrs[key] !== value))
      tr.setNodeMarkup(tablePos + 1 + offset, null, { ...row.attrs, ...attrs })
  })
  return tr
}

/** התא שהקו התחתון שלו ליד העכבר @returns {HTMLElement | null} */
function edgeCell(view, e) {
  const cell = e.target instanceof Element ? e.target.closest('td, th') : null
  if (!cell || !view.dom.contains(cell) || cell.closest('.pw-w')) return null
  return Math.abs(e.clientY - cell.getBoundingClientRect().bottom) <= EDGE ? cell : null
}

function startDrag(view, cell, e) {
  const where = cellPlace(view, cell)
  if (!where) return false
  const at = new TableGrid(view.state.doc.nodeAt(where.table)).cellAt(where.cell - where.table - 1)
  if (!at) return false
  const row = at.row + at.rowspan - 1,
    { doc } = view.state,
    now = cell.closest('table').getBoundingClientRect(),
    // תא ממוזג נמשך על כמה שורות, והגובה שמשתנה הוא של האחרונה
    line = [...cell.closest('table').rows].filter(r => !r.classList.contains('pw-w'))[row]
  const guide = el('div', { class: 'row-resize-guide' })
  Object.assign(guide.style, { left: now.left + 'px', width: now.width + 'px', top: e.clientY + 'px' })
  document.body.append(guide)
  const move = ev => (guide.style.top = ev.clientY + 'px')
  const up = ev => {
    document.removeEventListener('mousemove', move, true)
    document.removeEventListener('mouseup', up, true)
    guide.remove()
    const delta = (ev.clientY - e.clientY) / zoomOf(cell)
    if (Math.abs(delta) < 2 || view.state.doc !== doc) return
    const height = cleanHeight(Math.max(2, (line.offsetHeight + delta) / MM))
    if (height) view.dispatch(rowsStep(view.state.tr, where.table, [row], { height }))
  }
  document.addEventListener('mousemove', move, true)
  document.addEventListener('mouseup', up, true)
  return true
}

export const rowHeightPlugin = new Plugin({
  props: {
    handleDOMEvents: {
      mousemove(view, e) {
        if (!e.buttons)
          view.dom.classList.toggle(
            'row-resize-hover',
            !view.dom.classList.contains('col-resize-hover') && !!edgeCell(view, e)
          )
        return false
      },
      mouseleave(view) {
        view.dom.classList.remove('row-resize-hover')
        return false
      },
      mousedown(view, e) {
        const cell = e.button === 0 && view.editable ? edgeCell(view, e) : null
        if (!cell || !startDrag(view, cell, e)) return false
        e.preventDefault()
        return true
      }
    }
  }
})
