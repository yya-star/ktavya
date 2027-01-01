// @ts-check
// שינויים בהרבה הערות יחד: העברת הערות לסוג אחר, ופסקאות בסגנון מסוים שהופכות לכותרות צד. כל פעולה היא צעד ביטול אחד.
import { schema } from '../../doc/schema.js'
import { docState } from '../../ctx/doc.js'
import { newId } from '../../util.js'
import { isSideHead } from '../../doc/notelook.js'
import { inlineChange } from '../track/marks.js'
import { finalInline, finalText } from '../track/resolve.js'
import { markerPos, readyNoteType } from './create.js'
import { closeNote } from './view.js'

/** @typedef {{ from?: number, to?: number }} Scope */

const hasInner = node => node.content.content.some(n => n.type.name === 'note')
const ownStep = tr => tr.setMeta('closeHistory$', true)

/** ההערות שבגוף שאפשר להעביר לסוג toId. הערה שיש בתוכה הערה לא יכולה להיות כותרת צד
 * @param {any} doc @param {string} toId @param {(node: any, pos: number) => boolean} wanted */
function movable(doc, toId, wanted) {
  const found = [],
    side = docState.sys(toId).role === 'side'
  let skipped = 0
  doc.descendants((node, pos) => {
    if (node.type.name !== 'note') return true
    if (inlineChange(node, 'del')) return false
    if (node.attrs.sys !== toId && wanted(node, pos)) {
      if (side && hasInner(node)) skipped++
      else found.push({ node, pos })
    }
    return false
  })
  return { found, skipped }
}
function moveAll(toId, wanted) {
  // כרטיס של שולחן הביאורים נשאר פתוח: סגירה שלו היא חזרה לגוף
  if (docState.activeInner && !docState.activeInner.isDesk) closeNote(docState.activeInner)
  const view = docState.view
  if (!movable(view.state.doc, toId, wanted).found.length) return 0
  readyNoteType(toId)
  const { state } = view,
    { found } = movable(state.doc, toId, wanted),
    tr = state.tr
  // look הוא עיצוב של כותרת צד אחת, ואין לו משמעות בסוג אחר
  for (const { node, pos } of found) tr.setNodeMarkup(pos, null, { ...node.attrs, sys: toId, look: null })
  view.dispatch(ownStep(tr))
  return found.length
}
/** @param {string} fromId @param {Scope} scope */
const ofType =
  (fromId, { from = 0, to = Infinity }) =>
  (node, pos) =>
    node.attrs.sys === fromId && pos >= from && pos + node.nodeSize <= to

/** @param {any} doc @param {string} fromId @param {string} toId @param {Scope} [scope] */
export const notesOfType = (doc, fromId, toId, scope = {}) => movable(doc, toId, ofType(fromId, scope))

/** @param {string} fromId @param {string} toId @param {Scope} [scope] */
export const changeNoteType = (fromId, toId, scope = {}) => moveAll(toId, ofType(fromId, scope))

/** הערות שנבחרו אחת אחת, מכל סוג שהוא
 * @param {Set<string>} ids @param {string} toId @returns {{ moved: number, skipped: number }} */
export function moveNotes(ids, toId) {
  const wanted = node => ids.has(node.attrs.id),
    { skipped } = movable(docState.view.state.doc, toId, wanted)
  return { moved: moveAll(toId, wanted), skipped }
}

/** מפתח הסגנון של פסקה או כותרת, כמו בחלונית הסגנונות */
export const styleKey = (node, meta) =>
  node.type.name === 'heading'
    ? 'h:' + node.attrs.level
    : node.type.name === 'paragraph'
      ? 'p:' + (node.attrs.style || meta.settings.defaultStyle || 'body')
      : ''

/** הפסקאות בסגנון, וליד כל אחת הפסקה שכותרת הצד תעמוד לידה: הבאה אחריה שאינה בסגנון הזה
 * @param {any} doc @param {string} key @param {Scope} [scope] */
export function sideSources(doc, key, { from = 0, to = Infinity } = {}) {
  const found = []
  let skipped = 0,
    waiting = []
  doc.forEach((node, pos) => {
    if (styleKey(node, docState.meta) === key) {
      if (!finalText(node).trim() || pos + node.nodeSize <= from || pos >= to) return
      if (hasInner(node)) skipped++
      else waiting.push({ node, pos })
      return
    }
    if (!waiting.length) return
    if (node.isTextblock && !finalText(node).trim() && node.attrs.tc?.del) return
    if (node.isTextblock && finalText(node).trim()) for (const w of waiting) found.push({ ...w, target: pos })
    else skipped += waiting.length
    waiting = []
  })
  return { found, skipped: skipped + waiting.length }
}

/** @param {string} key @param {Scope} [scope] */
export function styleToSide(key, scope = {}) {
  if (docState.activeInner) closeNote(docState.activeInner)
  const view = docState.view,
    system = docState.meta.systems.find(isSideHead)
  if (!system || !sideSources(view.state.doc, key, scope).found.length) return 0
  readyNoteType(system.id)
  const { state } = view,
    { found } = sideSources(state.doc, key, scope),
    tr = state.tr
  // מהסוף להתחלה: כמה כותרות לאותה פסקה נשארות לפי הסדר
  for (const { node, pos, target } of [...found].reverse()) {
    const content = finalInline(node.children).map(n => n.mark(schema.marks.anchor.removeFromSet(n.marks)))
    // אחרי המילה הראשונה של הפסקה, כמו כותרת צד שמוסיפים כשהסמן בתחילתה.
    tr.insert(
      tr.mapping.map(markerPos(state, target + 1), -1),
      schema.nodes.note.create({ id: newId('n'), sys: system.id }, content)
    )
    tr.delete(pos, pos + node.nodeSize)
  }
  view.dispatch(ownStep(tr))
  return found.length
}
