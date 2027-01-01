// @ts-check
// כתיבה בתוך הביאורים שעל הדף: העורך של הביאור מוסתר, כמו העורך של הגוף, והטקסט, הסמן והסימון הם אלה שבעמוד.
// כל המקומות הם מקומות במסמך כולו, ולכן אותו קוד (ui/pages/onpage.js) עובד בגוף ובביאור
import { TextSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { openNoteById } from '../../editor/notes.js'
import { isReadOnly } from '../../editor/finaldoc.js'
import { lettersOf } from './pagetext.js'

/** @typedef {import('prosemirror-model').Node} PMNode
 * @typedef {{ id: string, node: PMNode, offset: number }} Inner ביאור, והמקום שלו בתוך הפסקה */

/** @type {WeakMap<PMNode, Inner[]>} */
const known = new WeakMap()
const NONE = []
/** הביאורים שבפסקה. פסקה שלא השתנתה לא נסרקת שוב @param {PMNode} block */
export function notesIn(block) {
  let all = known.get(block)
  if (all) return all
  all = NONE
  block.forEach((node, offset) => {
    if (node.type.name !== 'note' || !node.attrs.id) return
    if (all === NONE) all = []
    all?.push({ id: node.attrs.id, node, offset })
  })
  known.set(block, all)
  return all
}

/** הביאור שהמקום נמצא בתוכו, או null @param {PMNode} doc @param {number} pos
 * @returns {{ id: string, node: PMNode, start: number, end: number } | null} */
export function noteAround(doc, pos) {
  if (pos < 0 || pos > doc.content.size) return null
  const $p = doc.resolve(pos)
  for (let d = 1; d <= $p.depth; d++) {
    const node = $p.node(d)
    if (node.type.name === 'note')
      return node.attrs.id ? { id: node.attrs.id, node, start: $p.start(d), end: $p.end(d) } : null
  }
  return null
}

/** לכתוב בביאורים על הדף עצמו, ולא בחלונית */
export const writesNotes = () => userPrefs.prefs.notesOnPage !== false && !isReadOnly()

/** הביאור שנכתב עכשיו על הדף */
export function pageNote() {
  const nv = docState.activeInner
  return nv?.onPage && nv.innerView && !nv.innerView.isDestroyed ? nv : null
}

/** העורך שמקבל את ההקלדה */
export const writingView = () => pageNote()?.innerView || docState.view

/** הבחירה במקומות של המסמך כולו */
export function selectionNow() {
  const nv = pageNote(),
    sel = writingView().state.selection,
    by = nv ? nv.getPos() + 1 : 0
  return { anchor: sel.anchor + by, head: sel.head + by, from: sel.from + by, to: sel.to + by, empty: sel.empty }
}

/** מציב את הבחירה בתוך ביאור, ופותח אותו אם הוא סגור. false – הוא לא נפתח על הדף
 * @param {string} id @param {number} anchor @param {number} head במסמך כולו */
export function selectInNote(id, anchor, head) {
  if (pageNote()?.node.attrs.id !== id) {
    openNoteById(id)
    if (pageNote()?.node.attrs.id !== id) return false
  }
  const nv = pageNote(),
    { state } = nv.innerView,
    at = pos => state.doc.resolve(Math.max(0, Math.min(pos - nv.getPos() - 1, state.doc.content.size)))
  nv.innerView.dispatch(state.tr.setSelection(TextSelection.between(at(anchor), at(head))))
  nv.innerView.focus()
  return true
}

/** הביאור הבא או הקודם מאותו סוג @param {PMNode} doc @param {string} id @param {number} dir
 * @returns {{ id: string, node: PMNode, start: number } | null} */
export function nextNote(doc, id, dir) {
  /** @type {{ id: string, node: PMNode, start: number }[]} */
  const all = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    for (const x of notesIn(node)) all.push({ id: x.id, node: x.node, start: pos + 1 + x.offset + 1 })
    return false
  })
  const own = all.find(x => x.id === id),
    same = all.filter(x => x.node.attrs.sys === own?.node.attrs.sys)
  return same[same.findIndex(x => x === own) + dir] || null
}

/** חץ לצד בקצה של ביאור ממשיך לביאור הסמוך, כמו בטקסט רצוף
 * @param {{ shown: PMNode | null, toPage: (pos: number) => any, toDoc: (place: any) => number, select: (a: number, h: number) => void }} page
 * @param {string} key @returns {boolean} */
export function sideStep(page, key) {
  const sel = selectionNow(),
    at = pageNote() && page.shown && sel.empty ? page.toPage(sel.head) : null
  if (!at) return false
  // הטקסט בעברית: שמאלה הוא קדימה
  const on = key === 'ArrowLeft',
    size = lettersOf(at.node).chars.length
  if (on ? at.index < size : at.index > 0) return false
  const next = nextNote(/** @type {PMNode} */ (page.shown), at.id, on ? 1 : -1)
  if (!next) return false
  const pos = page.toDoc({ ...next, index: on ? 0 : lettersOf(next.node).chars.length })
  page.select(pos, pos)
  return true
}
