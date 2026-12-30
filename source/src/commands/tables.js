// טבלה חדשה, הצללת תאים ושורות כותרת
import { tableHeaderCount } from '../doc/tableheaders.js'
import { docState } from '../ctx/doc.js'
import { chooseTable, chooseCellColor } from '../ui/dialogs/table.js'
import { stop } from '../ui/dialogs/actionForm.js'
import { V, def } from './registry.js'
import { inTable, NO_TABLE, tableAt } from './tablecontext.js'
import { noFill, selectedCells } from './tablelook.js'
import { placeTable, tableNode } from './tableinsert.js'
import { canWrite, commit, stillSelected } from './transaction.js'

function addTable(v, state, columns, rows, header, fit = null) {
  if (!stillSelected(v, state)) return stop('הבחירה השתנתה. יש לבחור מחדש היכן להוסיף את הטבלה.')
  if (!Number.isInteger(columns) || !Number.isInteger(rows) || columns < 1 || columns > 63 || rows < 1 || rows > 100)
    return false
  const cells = Array.from({ length: rows }, () => Array(columns).fill([]))
  return placeTable(v, tableNode(state.schema, cells, { header, fit }))
}
function insertTable(choose) {
  const v = V()
  if (!canWrite(v) || v !== docState.view) return false
  const state = v.state
  if (!choose) return addTable(v, state, 3, 3, false)
  chooseTable((columns, rows, header, fit) => addTable(v, state, columns, rows, header, fit))
  return true
}
function fillCells() {
  const v = V()
  if (!canWrite(v)) return false
  const { state } = v,
    table = tableAt(state)
  if (!table) return stop(NO_TABLE)
  const cells = selectedCells(state)
  if (!cells.length) return false
  chooseCellColor(picked => {
    if (!stillSelected(v, state)) return stop('בחירת התאים השתנתה. יש לבחור את התאים מחדש.')
    const tr = v.state.tr,
      color = picked || noFill(table.node)
    for (const { node, pos } of cells)
      if (node.attrs.background !== color) tr.setNodeMarkup(pos, null, { ...node.attrs, background: color })
    return tr.docChanged ? commit(v, tr) : true
  }, cells[0].node.attrs.background)
  return true
}
/** count השורות הראשונות הן שורות כותרת, והשאר רגילות */
export function headersStep(tr, pos, count) {
  const table = tr.doc.nodeAt(pos),
    { table_header: head, table_cell: body } = table.type.schema.nodes,
    previous = tableHeaderCount(table)
  table.forEach((row, offset, r) => {
    if (r >= Math.max(previous, count)) return
    const type = r < count ? head : body
    row.forEach((cell, inner) => {
      if (cell.type !== type) tr.setNodeMarkup(pos + 1 + offset + 1 + inner, type, cell.attrs)
    })
  })
  return tr
}
const setHeaders = throughCursor =>
  inTable((v, { node, pos, rect }) => {
    const count = throughCursor ? rect.bottom : tableHeaderCount(node) ? 0 : 1,
      tr = headersStep(v.state.tr, pos, count)
    return tr.docChanged ? commit(v, tr) : true
  })
def('table', 'טבלה מהירה 3×3', 'הוספה', () => insertTable(false), { icon: '▦' })
def('table_choose', 'טבלה', 'הוספה', () => insertTable(true), {
  icon: '▦',
  desc: 'בחירת מספר השורות והעמודות והוספת שורת כותרת'
})
def('table_fill', 'הצללת תאים', 'טבלה', fillCells, { icon: '◩' })
def('table_header', 'שורת כותרת', 'טבלה', setHeaders(false), {
  icon: '▤',
  desc: 'כותרת חוזרת בשורה הראשונה או ביטול כל שורות הכותרת'
})
def('table_header_through', 'כותרת חוזרת עד השורה הנוכחית', 'טבלה', setHeaders(true), { icon: '▤' })
