// גבולות לפסקה מכפתור "גבולות", כמו ב־Word: כל צד נדלק ונכבה לחוד, והקו הוא האחרון שנבחר בחלון "גבולות והצללה".
// כשהסמן בטבלה הכפתור פועל על התאים, אם יש פקודה מתאימה לתאים.
import { docState } from '../ctx/doc.js'
import { BOX, SIDES, edgesOf, formatEdges, newEdge } from '../doc/paraborders.js'
import { styleFor } from '../doc/paraframe.js'
import { eachTextblock } from './format.js'
import { commands, def } from './registry.js'
import { canWrite } from './transaction.js'

const allowed = () => docState.view && !docState.activeInner && canWrite(docState.view)
/** @type {{ style?: string, width?: number, color?: string }} הקו שנבחר לאחרונה בחלון, עד סגירת התוכנה */
let line = {}
export const currentLine = () => line
export const rememberLine = ({ style, width, color }) => (line = { style, width, color })

export const edgesAt = node => edgesOf(node.attrs, styleFor(node, docState.meta))
/** מאפייני הפסקה עם הגבולות האלה. בלי גבולות בפסקה שלסגנון שלה יש – 'none' */
export function withEdges(node, edges) {
  const styled = edgesOf({}, styleFor(node, docState.meta))
  const text = formatEdges(edges) || (Object.keys(styled).length ? 'none' : null)
  return { ...node.attrs, edges: text, border: null, borderColor: null }
}
/** משנה את הגבולות של כל הפסקאות שבבחירה @param {(edges: import('../doc/paraborders.js').Edges) => any} change */
export function changeEdges(change) {
  if (!allowed()) return false
  const view = docState.view,
    tr = view.state.tr
  eachTextblock(view.state, (n, pos) => {
    if (!('edges' in n.attrs)) return
    const attrs = withEdges(n, change({ ...edgesAt(n) }))
    if (['edges', 'border', 'borderColor'].some(k => attrs[k] !== n.attrs[k])) tr.setNodeMarkup(pos, null, attrs)
  })
  if (tr.docChanged) view.dispatch(tr)
  view.focus()
  return true
}
const has = sides => {
  let all = null
  if (allowed()) eachTextblock(docState.view.state, n => (all = (all ?? true) && sides.every(s => edgesAt(n)[s])))
  return !!all
}
/** מדליק את הצדדים בכל הפסקאות, ואם כולם דלוקים – מכבה אותם */
function toggleSides(sides) {
  const off = has(sides)
  return changeEdges(edges => {
    for (const s of sides)
      if (off) delete edges[s]
      else edges[s] ||= newEdge(s, line)
    return edges
  })
}

// בתא: הפקודות של הטבלה. מעדיפים גבול לתא עצמו, כשיש פקודה כזאת, ואחרת את מראה הטבלה כולה
const CELL_COMMANDS = {
  top: ['cell_border_top'],
  bottom: ['cell_border_bottom'],
  right: ['cell_border_right'],
  left: ['cell_border_left'],
  box: ['cell_border_box', 'table_borders_outer'],
  topbottom: [],
  between: ['cell_border_inner', 'table_borders_inner'],
  none: ['cell_border_none', 'table_borders_none']
}
const inTable = () => {
  const { selection } = docState.view.state,
    { $from } = selection
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.spec.tableRole) return true
  return typeof selection.forEachCell === 'function'
}
const cellCommand = kind =>
  allowed() && inTable() ? CELL_COMMANDS[kind].map(id => commands.get(id)).find(Boolean) : null

const icon = sides => {
  const at = { top: 'M2 2.5h12', bottom: 'M2 13.5h12', left: 'M2.5 2v12', right: 'M13.5 2v12', between: 'M2 8h12' }
  return `<svg class="ki" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path opacity=".35" stroke-dasharray="1 1.4" d="${Object.values(at).join('')}"/><path stroke-width="1.8" d="${sides.map(s => at[s]).join('')}"/></svg>`
}
const KINDS = {
  box: ['מסגרת לפסקה', BOX],
  bottom: ['קו מתחת לפסקה', ['bottom']],
  top: ['קו מעל הפסקה', ['top']],
  right: ['קו מימין לפסקה', ['right']],
  left: ['קו משמאל לפסקה', ['left']],
  topbottom: ['קו מעל ומתחת לפסקה', ['top', 'bottom']],
  between: ['קו בין הפסקאות', ['between']]
}
for (const [kind, [name, sides]] of Object.entries(KINDS))
  def('para_border_' + kind, name, 'פסקה', () => (cellCommand(kind) || { run: () => toggleSides(sides) }).run(), {
    icon: icon(sides),
    active: () => !cellCommand(kind) && has(sides)
  })
def(
  'para_border_none',
  'בלי גבול לפסקה',
  'פסקה',
  () => (cellCommand('none') || { run: () => changeEdges(() => ({})) }).run(),
  { icon: icon([]) }
)
def(
  'borders_dialog',
  'גבולות והצללה…',
  'פסקה',
  () => {
    if (!allowed()) return false
    import('../ui/dialogs/borders.js').then(m => m.bordersDialog())
    return true
  },
  { icon: icon(SIDES), desc: 'סוג הקו, העובי, הצבע והמרחק לכל צד של הפסקה, וצבע הרקע' }
)
