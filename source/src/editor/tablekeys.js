// Tab בטבלה כמו ב־Word: Tab עובר לתא הבא ובוחר את התוכן שלו, Shift+Tab – לתא הקודם, ו־Tab בתא האחרון מוסיף שורה.
// מחוץ לטבלה Tab ממשיך לטפל כרגיל (תחנות טאב, רשימות).
import { Plugin, TextSelection } from 'prosemirror-state'
import { TableGrid } from '../doc/tablegrid.js'

/** עומק הטבלה שבה נמצא המיקום, או 0 */
function tableDepth($pos) {
  for (let d = $pos.depth; d > 0; d--) if ($pos.node(d).type.spec.tableRole === 'table') return d
  return 0
}

/** מיקומי התאים בטבלה, לפי סדר המסמך (שורה אחרי שורה) */
export function cellPositions(doc, tablePos) {
  const out = []
  doc.nodeAt(tablePos).forEach((row, rowOffset) => {
    row.forEach((cell, cellOffset) => out.push(tablePos + 1 + rowOffset + 1 + cellOffset))
  })
  return out
}

function selectCell(state, pos) {
  const cell = state.doc.nodeAt(pos)
  return TextSelection.create(state.doc, pos + 2, pos + cell.nodeSize - 2)
}

/** @param {import('prosemirror-view').EditorView} view @param {number} dir */
export function moveCell(view, dir) {
  const { state } = view
  const $from = state.selection.$from
  const d = tableDepth($from)
  if (!d) return false
  const tablePos = $from.before(d)
  const cells = cellPositions(state.doc, tablePos)
  const at = cells.indexOf($from.before(d + 2))
  if (at < 0) return false
  const next = at + dir
  if (next < 0) return true
  if (next < cells.length) {
    view.dispatch(state.tr.setSelection(selectCell(state, cells[next])).scrollIntoView())
    return true
  }
  // Tab בתא האחרון: שורה חדשה בעיצוב של האחרונה, והסמן בתא הראשון שלה
  const grid = new TableGrid(state.doc.nodeAt(tablePos)),
    { height } = grid,
    end = tablePos + grid.table.nodeSize - 1
  grid.insertRows(height, 1, height - 1)
  const rows = grid.build().table.content.cutByIndex(height - 1, height + 1),
    added = state.tr.replaceWith(end - grid.table.lastChild.nodeSize, end, rows)
  const after = cellPositions(added.doc, tablePos)
  const first = after[cells.length]
  added.setSelection(TextSelection.create(added.doc, first + 2))
  view.dispatch(added.scrollIntoView())
  return true
}

export const tableKeysPlugin = new Plugin({
  props: {
    handleKeyDown(view, e) {
      if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return false
      if (!moveCell(view, e.shiftKey ? -1 : 1)) return false
      e.preventDefault()
      return true
    }
  }
})
