import { tableHeaderCount } from '../doc/tableheaders.js'
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { newId } from '../util.js'
import { chooseTable, chooseCellColor } from '../ui/dialogs/table.js'
import { stop } from '../ui/dialogs/actionForm.js'
import { V, def, run } from './registry.js'
import { canWrite, commit, stillSelected } from './transaction.js'
import {
  addRowAfter,
  addColumnAfter,
  deleteRow,
  deleteColumn,
  deleteTable,
  mergeCells,
  splitCell
} from 'prosemirror-tables'

function beforeCell(row) {
  const v = V()
  if (!canWrite(v)) return false
  const { state } = v,
    { $from: f } = state.selection
  let d = f.depth
  while (d > 0 && f.node(d).type.name !== 'table') d--
  if (!d || f.depth < d + 2) return stop('יש להציב את הסמן בתא בטבלה.')
  const table = f.node(d),
    col = f.index(d + 1),
    tr = state.tr
  if (
    table.content.content.some(
      r =>
        r.childCount !== table.firstChild.childCount ||
        r.content.content.some(c => c.attrs.rowspan !== 1 || c.attrs.colspan !== 1)
    )
  )
    return stop('הוספה לפני התא זמינה בטבלה ללא תאים ממוזגים.')
  if (row) {
    const cells = f.node(d + 1).content.content.map(c => c.type.createAndFill({ colwidth: c.attrs.colwidth }))
    tr.insert(f.before(d + 1), state.schema.nodes.table_row.create(null, cells))
  } else {
    const positions = []
    table.forEach((r, offset) => {
      const pos = f.start(d) + offset + 1 + r.content.cutByIndex(0, col).size
      positions.push([pos, r.child(col).type.createAndFill()])
    })
    for (const [pos, c] of positions.reverse()) tr.insert(pos, c)
  }
  return commit(v, tr)
}
def('table_row_before', 'טבלה: הוספת שורה מעל', 'טבלה', () => beforeCell(true), { icon: '↑' })
def('table_col_before', 'טבלה: הוספת עמודה לפני', 'טבלה', () => beforeCell(false), { icon: '→' })
def('table_row', 'טבלה: הוספת שורה מתחת', 'טבלה', run(addRowAfter), { icon: '▦+ש' })
def('table_col', 'טבלה: הוספת עמודה אחרי', 'טבלה', run(addColumnAfter), { icon: '▦+ע' })
def('table_delrow', 'טבלה: מחיקת שורה', 'טבלה', run(deleteRow), { icon: '▦−ש' })
def('table_delcol', 'טבלה: מחיקת עמודה', 'טבלה', run(deleteColumn), { icon: '▦−ע' })
def('table_merge', 'טבלה: מיזוג תאים', 'טבלה', run(mergeCells), { icon: '▦⊔' })
def('table_split', 'טבלה: פיצול תא', 'טבלה', run(splitCell), { icon: '▦⊓' })
def('table_delete', 'טבלה: מחיקת הטבלה', 'טבלה', run(deleteTable), { icon: '▦✕' })

// Insert after the current top-level block. Move the caret into the first cell.
function addTable(v, state, columns, rows, header) {
  if (!stillSelected(v, state)) return stop('הבחירה השתנתה. יש לבחור מחדש היכן להוסיף את הטבלה.')
  if (!Number.isInteger(columns) || !Number.isInteger(rows) || columns < 1 || columns > 63 || rows < 1 || rows > 100)
    return false
  const { nodes } = state.schema
  const content = Array.from({ length: rows }, (_, r) => {
    const type = header && r === 0 ? nodes.table_header : nodes.table_cell
    return nodes.table_row.create(
      null,
      Array.from({ length: columns }, () => type.create(null, nodes.paragraph.create({ id: newId() })))
    )
  })
  const end = state.selection.$to
  const at = end.depth ? end.after(1) : end.pos
  const tr = state.tr.insert(at, nodes.table.createChecked(null, content))
  tr.setSelection(TextSelection.create(tr.doc, at + 4))
  return commit(v, tr)
}
function insertTable(choose) {
  const v = V()
  if (!canWrite(v) || v !== docState.view) return false
  const state = v.state
  if (!choose) return addTable(v, state, 3, 3, false)
  chooseTable((columns, rows, header) => addTable(v, state, columns, rows, header))
  return true
}
function currentTable(state) {
  const { $from: f, $to: t } = state.selection
  for (let d = f.depth; d > 0; d--) {
    if (f.node(d).type.name === 'table' && t.depth >= d && t.node(d) === f.node(d))
      return { node: f.node(d), start: f.start(d) }
  }
  return null
}
function fillCells() {
  const v = V()
  if (!canWrite(v)) return false
  const state = v.state
  if (!currentTable(state)) return stop('יש להציב את הסמן בתוך תא או לסמן תאים בטבלה.')
  const cells = []
  const remember = (node, pos) => {
    if (['table_cell', 'table_header'].includes(node.type.name)) {
      cells.push({ node, pos })
      return false
    }
  }
  const selection = state.selection
  if (typeof selection.forEachCell === 'function') selection.forEachCell(remember)
  else state.doc.nodesBetween(selection.from, selection.to, remember)
  if (!cells.length) return false
  chooseCellColor(color => {
    if (!stillSelected(v, state)) return stop('בחירת התאים השתנתה. יש לבחור את התאים מחדש.')
    const tr = v.state.tr
    for (const { node, pos } of cells)
      if (node.attrs.background !== color) tr.setNodeMarkup(pos, null, { ...node.attrs, background: color })
    return tr.docChanged ? commit(v, tr) : true
  }, cells[0].node.attrs.background)
  return true
}
function setHeaders(throughCursor) {
  const v = V()
  if (!canWrite(v)) return false
  const state = v.state,
    table = currentTable(state)
  if (!table) return stop('יש להציב את הסמן בטבלה.')
  const { table_header: head, table_cell: body } = state.schema.nodes
  const previous = tableHeaderCount(table.node)
  const end = state.selection.$to
  let depth = end.depth
  while (depth > 0 && end.node(depth) !== table.node) depth--
  const count = throughCursor ? end.index(depth) + 1 : previous ? 0 : 1
  const tr = state.tr
  table.node.forEach((row, offset, r) => {
    if (r >= Math.max(previous, count)) return
    const type = r < count ? head : body
    row.forEach((cell, inner) => {
      if (cell.type !== type) tr.setNodeMarkup(table.start + offset + 1 + inner, type, cell.attrs)
    })
  })
  return tr.docChanged ? commit(v, tr) : true
}
def('table', 'טבלה מהירה 3×3', 'הוספה', () => insertTable(false), { icon: '▦' })
def('table_choose', 'טבלה', 'הוספה', () => insertTable(true), {
  icon: '▦',
  desc: 'בחירת מספר השורות והעמודות והוספת שורת כותרת'
})
def('table_fill', 'הצללת תאים', 'טבלה', fillCells, { icon: '◩' })
def('table_header', 'שורת כותרת', 'טבלה', () => setHeaders(false), {
  icon: '▤',
  desc: 'כותרת חוזרת בשורה הראשונה או ביטול כל שורות הכותרת'
})
def('table_header_through', 'כותרת חוזרת עד השורה הנוכחית', 'טבלה', () => setHeaders(true), { icon: '▤' })
