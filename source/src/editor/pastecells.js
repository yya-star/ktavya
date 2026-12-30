// @ts-check
// הדבקה כשהסמן בתוך טבלה. תאים שהועתקו נכנסים לתאים שמהסמן והלאה; ובתא, שיש בו רק פסקאות, כותרות ורשימות נכנסות
// כפסקאות, תמונה נכנסת בשורה, וטבלה או מפריד – אחרי הטבלה. בלי זה הטבלה הייתה נחתכת לשתיים במקום של ההדבקה.
import { Fragment, Slice } from 'prosemirror-model'
import { tableEditing } from 'prosemirror-tables'
import { docState } from '../ctx/doc.js'
import { schema } from '../doc/schema.js'
import { LISTS } from '../doc/listlabels.js'
import { flatten, fold, spelled } from '../doc/flatfold.js'
import { markText } from '../doc/flatlist.js'
import { pictureInCell } from './pictureplace.js'

const TABLE = /^(table|row|cell|header_cell)$/
const { hard_break: lineBreak, list_mark: mark } = schema.nodes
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

/** פסקאות שהועתקו מתוך תא אחד: הלוח עוטף אותן בטבלה, וכאן הן חוזרות להיות רק פסקאות @param {Slice} slice */
function bare({ content, openStart, openEnd }) {
  while (content.childCount === 1 && openStart > 1 && openEnd > 1 && isPart(content.firstChild)) {
    content = /** @type {any} */ (content.firstChild).content
    openStart--
    openEnd--
  }
  return new Slice(content, openStart, openEnd)
}

const asParagraph = (node, li = node.attrs.li) =>
  schema.nodes.paragraph.create(
    {
      ...Object.fromEntries(Object.entries(node.attrs).filter(([key]) => key in schema.nodes.paragraph.spec.attrs)),
      li: li || null
    },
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
  let listed = false
  const sort = node => {
    if (node.isTextblock) inside.push(asParagraph(node))
    else if (LISTS.has(node.type.name) && !docState.meta?.word) {
      listed = true
      for (const { node: block, li } of flatten(node))
        block.isTextblock ? inside.push(asParagraph(block, li)) : sort(block)
    } else if (node.type === schema.nodes.image)
      inside.push(...pictureInCell(node, docState.view, state.selection.from, docState.meta))
    else if (node.isLeaf || isPart(node)) rest.push(node)
    else node.forEach(sort)
  }
  content.forEach(sort)
  // רשימה שמודבקת בתא ריק: גם הפריט הראשון שומר על המספר שלו
  const whole = listed && !state.selection.$from.parent.content.size,
    open = side => (side && inside.length && !whole ? 1 : 0)
  return { slice: new Slice(Fragment.from(inside), open(openStart), open(openEnd)), rest, after }
}

/** פריטים של תא ושל ביאור במקום שאין בו כאלה: המספר נעשה טקסט. word – במסמך Word, שהמספור שלו אחר, גם בתאים ובביאורים
 * @param {Slice} slice @param {boolean} word */
function written(slice, word) {
  const walk = (fragment, inNote = false) =>
    Fragment.from(
      fragment.content.map(n => {
        if (n.type === mark) return word || !inNote ? schema.text(markText(n.attrs.li).trim() + ' ') : n
        const own = n.isLeaf ? n : n.copy(walk(n.content, n.type === schema.nodes.note))
        return word && n.attrs.li ? spelled(own) : own
      })
    )
  return new Slice(walk(slice.content), slice.openStart, slice.openEnd)
}

/** פסקאות ממוספרות של תא, מחוץ לטבלה: שם הן רשימה רגילה
 * @param {{ selection: any }} state @param {Slice} slice @returns {Slice} */
function forBody(state, slice) {
  const { content, openStart } = slice,
    nodes = content.content
  // בביאור הפריטים הם סימנים בתוך השורה, ואין מה לקפל
  if (!nodes.some(n => n.isTextblock && n.attrs.li) || tableEnd(state) != null) return slice
  // חלק מפסקה אחת הוא רק טקסט
  return nodes.length === 1 && openStart ? slice : new Slice(Fragment.from(fold(nodes)), 0, 0)
}
/** הקטע כמו שהוא מתאים למקום הבחירה @param {{ selection: any }} state @param {Slice} slice */
export const fitted = (state, slice) => forCell(state, bare(slice))?.slice || forBody(state, bare(slice))

/** מכניס קטע במקום הבחירה, גם כשהיא בתוך תא @param {any} tr @param {Slice} slice */
export function insertSlice(tr, slice) {
  const cell = forCell(tr, bare(slice)),
    content = cell?.slice || forBody(tr, bare(slice))
  if (cell?.rest.length) tr.insert(cell.after, cell.rest)
  return tr.replaceSelection(content)
}

/** בעורך ביאור אין פסקאות: כל פסקה מודבקת נכנסת בשורה חדשה, ופריט של רשימה עם המספר שלו @param {Slice} slice
 * @param {any} view */
export function forNote(slice, view) {
  const note = !!view?.state.doc.inlineContent,
    word = !!docState.meta?.word
  if (word || !note) slice = written(slice, word)
  if (!note) return slice
  /** @type {{ content: Fragment, li: any }[]} */
  const lines = []
  const sort = (node, li = node.attrs.li) => {
    if (node.isTextblock) lines.push({ content: node.content, li })
    else if (LISTS.has(node.type.name)) for (const { node: block, li } of flatten(node)) sort(block, li)
    else node.forEach(child => sort(child))
  }
  slice.content.forEach(n => n.isBlock && sort(n))
  if (lines.length < 2) return slice
  const joined = lines.map(({ content, li }) => {
    if (!li) return content
    return content.addToStart(!word ? mark.create({ li }) : schema.text(markText(li).trim() + ' '))
  })
  return new Slice(
    joined.reduce((all, line) => all.addToEnd(lineBreak.create()).append(line)),
    0,
    0
  )
}
