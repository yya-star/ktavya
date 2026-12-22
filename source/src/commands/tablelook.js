// מראה הטבלה: גבולות, יישור אנכי בתאים ויישור הטבלה בעמוד
import { stop } from '../ui/dialogs/actionForm.js'
import { V, def } from './registry.js'
import { canWrite, commit } from './transaction.js'
import { columnWidths, allWidths } from '../doc/tablewidths.js'
import { setWidths } from '../editor/tablewidth.js'

function tableAt(state) {
  const { $from: f } = state.selection
  for (let d = f.depth; d > 0; d--)
    if (f.node(d).type.spec.tableRole === 'table') return { node: f.node(d), pos: f.before(d) }
  return null
}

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

export const TABLE_BORDERS = [
  ['all', 'כל הגבולות', '▦'],
  ['outer', 'גבולות חיצוניים', '□'],
  ['inner', 'גבולות פנימיים', '┼'],
  ['horiz', 'קווים לרוחב בלבד', '☰'],
  ['none', 'בלי גבולות', '⬚']
]
for (const [k, n, icon] of TABLE_BORDERS)
  def('table_borders_' + k, 'טבלה: ' + n, 'טבלה', () => setTable('borders', k === 'all' ? null : k), { icon })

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

// פיזור עמודות שווה: אותו רוחב כולל (או הרוחב שהטבלה תופסת עכשיו), מחולק שווה
def(
  'table_even',
  'פיזור עמודות',
  'טבלה',
  () => {
    const v = V()
    if (!canWrite(v)) return false
    const t = tableAt(v.state)
    if (!t) return stop('יש להציב את הסמן בטבלה.')
    const widths = columnWidths(t.node)
    const dom = v.nodeDOM(t.pos)
    const table = dom?.matches?.('table') ? dom : dom?.querySelector?.('table')
    const total = allWidths(widths) ? widths.reduce((a, b) => a + b, 0) : table?.getBoundingClientRect().width
    if (!total) return true
    const even = total / widths.length
    return setWidths(
      v,
      t.pos,
      widths.map(() => even)
    )
  },
  { icon: '⇹', desc: 'כל העמודות באותו רוחב' }
)
