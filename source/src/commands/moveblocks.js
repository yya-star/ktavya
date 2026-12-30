// העברה למעלה ולמטה, כמו Alt+Shift+חץ ב־Word: כל הפסקאות שבבחירה, פריטים בתוך הרשימה שלהם, ובטבלה – השורות.
// מעבירים את השכן שמעבר לבחירה, ולכן הבחירה והביאורים שבה נשארים כמו שהם.
import { docState } from '../ctx/doc.js'
import { stop } from '../ui/dialogs/actionForm.js'
import { wordCommandLimit } from './availability.js'
import { def } from './registry.js'

/** ההורה שהילדים שלו זזים: הטבלה, הרשימה או החיבור, עם טווח הילדים שבבחירה */
function movable(state) {
  const { $from, $to } = state.selection
  for (let d = Math.min($from.depth, $to.depth); d > 0; d--) {
    const node = $from.node(d)
    if ($to.node(d) !== node) continue
    const table = node.type.spec.tableRole === 'table'
    if (!table && !node.type.name.endsWith('_list')) continue
    const range = rangeAt($from, $to, d)
    // רשימה שכולה מסומנת, או שיש בה פריט אחד – הבלוק כולו זז
    if (table || range.last - range.first + 1 < node.childCount)
      return { ...range, parent: node, start: $from.start(d), table }
  }
  return { ...rangeAt($from, $to, 0), parent: state.doc, start: 0, table: false }
}
function rangeAt($from, $to, d) {
  const first = $from.index(d)
  let last = $to.depth > d ? $to.index(d) : Math.max(first, $to.index(d) - 1)
  // בחירה שנגמרת בתחילת הפסקה הבאה לא כוללת אותה
  if (last > first && !$to.parentOffset && $to.parent.isTextblock && $to.start(d + 1) + ($to.depth - d - 1) === $to.pos)
    last--
  return { first, last }
}
const crossesRows = table => table.content.content.some(row => row.content.content.some(cell => cell.attrs.rowspan > 1))

export function moveBlock(dir) {
  const view = docState.view,
    { state } = view,
    { parent, start, first, last, table } = movable(state)
  if (table) {
    const limit = wordCommandLimit('table_row', docState)
    if (limit) return stop(limit)
    if (crossesRows(parent)) return stop('בטבלה עם תאים ממוזגים לגובה אי אפשר להעביר שורות.')
  }
  const other = dir < 0 ? first - 1 : last + 1
  if (other < 0 || other >= parent.childCount) return true
  const offset = i => {
    let at = start
    for (let k = 0; k < i; k++) at += parent.child(k).nodeSize
    return at
  }
  const neighbour = parent.child(other),
    { tr } = state
  if (dir < 0) tr.insert(offset(last + 1), neighbour).delete(offset(other), offset(first))
  else tr.delete(offset(other), offset(other + 1)).insert(offset(first), neighbour)
  // המזהה של השכן נשאר שלו, והביאורים שלו לא נמחקו
  view.dispatch(tr.setMeta('explicitDelete', true).scrollIntoView())
  return true
}
def('move_up', 'העברת פסקה למעלה (עם הערותיה)', 'עריכה', () => moveBlock(-1), {
  key: 'Alt-ArrowUp',
  icon: '⇡¶',
  desc: 'כל הפסקאות שבבחירה. ברשימה – הפריט, ובטבלה – השורה'
})
def('move_down', 'העברת פסקה למטה (עם הערותיה)', 'עריכה', () => moveBlock(1), {
  key: 'Alt-ArrowDown',
  icon: '⇣¶',
  desc: 'כל הפסקאות שבבחירה. ברשימה – הפריט, ובטבלה – השורה'
})
