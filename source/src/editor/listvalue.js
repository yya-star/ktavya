// @ts-check
// המספר והמקום של פריט ברשימה בחיבור רושם: ערך חדש, המשך של הרשימה הקודמת, וכניסות. התבניות עצמן – listedit.js
import { schema } from '../doc/schema.js'
import { listAt, resolveLists } from '../doc/listlabels.js'
import { connected, setSpec, splitAt } from './listedit.js'

/** @typedef {import('./listedit.js').Result} Result */
/** @typedef {import('../doc/listformat.js').ListLevel} ListLevel */
/** @typedef {import('prosemirror-state').EditorState} EditorState */

const { ordered_list: ordered } = schema.nodes
const NO_LIST = 'יש להציב את הסמן בתוך רשימה ממוספרת.'
const NO_PREVIOUS = 'אין לפני הרשימה הזאת רשימה ממוספרת שאפשר להמשיך.'

/** הפריט שהסמן בו: הרשימה שלו והמספר שלו @param {EditorState} state */
export function currentItem(state) {
  const { $from } = state.selection,
    at = listAt($from)
  if (!at) return null
  const { items, lists } = resolveLists(state.doc),
    pos = $from.before(at.d + 1),
    index = $from.index(at.d),
    list = lists.find(l => l.pos === at.pos)
  // המספר בכל אחת מהרמות שמעל
  const counts = []
  for (let d = 1; d <= at.d; d++) {
    const above = lists.find(l => l.pos === $from.before(d))
    if (above) counts[above.level] = above.first + $from.index(d)
  }
  return {
    ...at,
    list,
    itemPos: pos,
    index,
    counts,
    value: list.first + index,
    label: items.find(i => i.pos === pos)?.label
  }
}
/** מספר חדש לפריט שהסמן בו. פריט באמצע הרשימה פותח רשימה חדשה מכאן @param {EditorState} state @param {number} value
 * @returns {Result} */
export function setValue(state, value) {
  const at = currentItem(state)
  if (!at || at.spec.fmt === 'bullet') return NO_LIST
  const attrs = { order: value, cont: false, ...(at.node.type === ordered ? {} : { kind: 'decimal' }) }
  if (at.index) return splitAt(state.tr, at.itemPos, attrs, ordered)
  return state.tr.setNodeMarkup(at.pos, ordered, { ...at.node.attrs, ...attrs })
}
/** המספור ממשיך את הרשימה הקודמת, גם אם יש ביניהן פסקאות @param {EditorState} state @returns {Result} */
export function continueList(state) {
  const at = currentItem(state)
  if (!at || at.spec.fmt === 'bullet') return NO_LIST
  const before = resolveLists(state.doc).lists.filter(
      l => l.pos < at.pos && l.depth === at.depth && l.spec.fmt !== 'bullet'
    ),
    previous = before.at(-1)
  if (!previous) return NO_PREVIOUS
  const { tr, doc } = state,
    { levels, base, kind } = previous.node.attrs
  // שתי רשימות צמודות נעשות רשימה אחת
  if (previous.pos + previous.node.nodeSize === at.pos && previous.node.type === ordered) {
    tr.join(at.pos)
    return tr.setNodeMarkup(previous.pos, null, { ...previous.node.attrs, tight: at.node.attrs.tight })
  }
  const nested = at.governed && at.governor?.root !== at.pos,
    look = nested ? {} : { levels, base, kind: kind || 'decimal' }
  return tr.setNodeMarkup(at.pos, ordered, {
    ...doc.nodeAt(at.pos)?.attrs,
    ...look,
    cont: true,
    order: nested ? previous.last + 1 : at.node.attrs.order || 1
  })
}

/** מיקום המספר והטקסט ברמה שהסמן בה @param {EditorState} state @param {Partial<ListLevel>} change @returns {Result} */
export function setIndent(state, change) {
  const at = listAt(state.selection.$from)
  return at ? setSpec(state.tr, at, spec => ({ ...spec, ...change }), connected(state)) : NO_LIST
}
