// מראה הטבלה: גבולות, יישור אנכי בתאים ויישור הטבלה בעמוד
import { stop } from '../ui/dialogs/actionForm.js'
import { V, def } from './registry.js'
import { canWrite, commit } from './transaction.js'
import { cleanEdges, SIDES } from '../doc/tableedges.js'
import { readLook } from '../doc/tablelooks.js'
import { inTable, tableAt } from './tablecontext.js'

/** התאים שבבחירה (בחירת תאים, או התא שבו הסמן) */
export function selectedCells(state) {
  const cells = []
  const remember = (node, pos) => {
    const role = node.type.spec.tableRole
    if (role === 'cell' || role === 'header_cell') {
      cells.push({ node, pos })
      return false
    }
  }
  const sel = state.selection
  if (typeof sel.forEachCell === 'function') sel.forEachCell(remember)
  else state.doc.nodesBetween(sel.from, sel.to, remember)
  return cells
}

function setTable(key, value) {
  const v = V()
  if (!canWrite(v)) return false
  const t = tableAt(v.state)
  if (!t) return stop('יש להציב את הסמן בטבלה.')
  if (t.node.attrs[key] === value) return true
  return commit(v, v.state.tr.setNodeMarkup(t.pos, null, { ...t.node.attrs, [key]: value }))
}

function setCells(key, value) {
  const v = V()
  if (!canWrite(v)) return false
  if (!tableAt(v.state)) return stop('יש להציב את הסמן בתא בטבלה.')
  const tr = v.state.tr
  for (const { node, pos } of selectedCells(v.state))
    if (node.attrs[key] !== value) tr.setNodeMarkup(pos, null, { ...node.attrs, [key]: value })
  return tr.docChanged ? commit(v, tr) : true
}

/** הרקע של תא שבחרו לו "ללא". סגנון הטבלה צובע תאים, ולכן שם צריך לכתוב שהתא שקוף */
export const noFill = table => (readLook(table.attrs.look) || table.attrs.face ? 'transparent' : null)

export const TABLE_BORDERS = [
  ['all', 'כל הגבולות', '▦'],
  ['outer', 'גבולות חיצוניים', '□'],
  ['inner', 'גבולות פנימיים', '┼'],
  ['horiz', 'קווים לרוחב בלבד', '☰'],
  ['none', 'בלי גבולות', '⬚']
]
// צורת הגבולות של כל הטבלה. היא באה במקום קווים שנקבעו לתאים (tableborders.js) ובמקום הקווים של סגנון הטבלה
const shapeBorders = kind =>
  inTable((v, { node, pos, grid, start }) => {
    const { tr } = v.state,
      borders = kind === 'all' && !readLook(node.attrs.look) ? null : kind
    if (node.attrs.borders !== borders) tr.setNodeMarkup(pos, null, { ...node.attrs, borders })
    for (const { node: cell, pos: at } of grid.cells) {
      const { edges } = cell.attrs
      if (!edges || !SIDES.some(side => edges[side])) continue
      const cross = cleanEdges({ down: edges.down, up: edges.up })
      tr.setNodeMarkup(start + at, null, { ...cell.attrs, edges: cross })
    }
    return tr.docChanged ? commit(v, tr) : true
  })
for (const [k, n, icon] of TABLE_BORDERS) def('table_borders_' + k, 'כל הטבלה: ' + n, 'טבלה', shapeBorders(k), { icon })

for (const [k, n, icon] of [
  ['top', 'למעלה', '⤒'],
  ['middle', 'באמצע', '⇕'],
  ['bottom', 'למטה', '⤓']
])
  def('table_valign_' + k, 'יישור בתא: ' + n, 'טבלה', () => setCells('valign', k === 'top' ? null : k), { icon })

for (const [k, n, icon] of [
  ['start', 'לימין', '⇥'],
  ['center', 'למרכז', '↔'],
  ['end', 'לשמאל', '⇤']
])
  def('table_align_' + k, 'יישור הטבלה ' + n, 'טבלה', () => setTable('align', k === 'start' ? null : k), { icon })
