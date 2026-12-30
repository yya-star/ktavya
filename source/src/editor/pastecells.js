// @ts-check
// הדבקה כשהסמן בתוך טבלה. תאים שהועתקו נכנסים לתאים שמהסמן והלאה; ובתא, שיש בו רק פסקאות, כותרות ורשימות נכנסות
// כפסקאות, ותמונה, טבלה או מפריד – אחרי הטבלה. בלי זה הטבלה הייתה נחתכת לשתיים במקום של ההדבקה.
import { Fragment, Slice } from 'prosemirror-model'
import { tableEditing } from 'prosemirror-tables'
import { schema } from '../doc/schema.js'

const TABLE = /^(table|row|cell|header_cell)$/
const isPart = node => TABLE.test(node.type.spec.tableRole || '')

/** מקום הסוף של הטבלה שהסמן בה, או null @param {any} state @returns {number | null} */
function tableEnd({ selection: { $from } }) {
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type === schema.nodes.table) return $from.after(d)
  return null
}

/** תאים שהועתקו מטבלה, אל תוך טבלה @param {any} view @param {any} event @param {Slice} slice @returns {boolean} */
export function pasteCells(view, event, slice) {
  const { content } = slice
  if (tableEnd(view.state) == null || !content.childCount || !content.content.every(isPart)) return false
  return !!tableEditing().props.handlePaste?.call(/** @type {any} */ (null), view, event, slice)
}

const asParagraph = node =>
  schema.nodes.paragraph.create(
    Object.fromEntries(Object.entries(node.attrs).filter(([key]) => key in schema.nodes.paragraph.spec.attrs)),
    node.content
  )

/** מה שנכנס לתא, ומה שיבוא אחרי הטבלה (after – המקום במסמך). ‎null – הכול יכול להיכנס כמו שהוא
 * @param {{ selection: any }} state @param {Slice} slice @returns {{ slice: Slice, rest: any[], after: number } | null} */
export function forCell(state, slice) {
  const after = tableEnd(state),
    { content, openStart, openEnd } = slice
  if (after == null || content.content.every(n => n.isInline || n.type === schema.nodes.paragraph)) return null
  /** @type {any[]} */
  const inside = [],
    /** @type {any[]} */
    rest = []
  const sort = node => {
    if (node.isTextblock) inside.push(asParagraph(node))
    else if (node.isLeaf || isPart(node)) rest.push(node)
    else node.forEach(sort)
  }
  content.forEach(sort)
  const open = side => (side && inside.length ? 1 : 0)
  return { slice: new Slice(Fragment.from(inside), open(openStart), open(openEnd)), rest, after }
}

/** מכניס קטע במקום הבחירה, גם כשהיא בתוך תא @param {any} tr @param {Slice} slice */
export function insertSlice(tr, slice) {
  const cell = forCell(tr, slice)
  if (cell?.rest.length) tr.insert(cell.after, cell.rest)
  return tr.replaceSelection(cell?.slice || slice)
}
