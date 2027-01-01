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

/** ההערות מסוג fromId שאפשר להעביר. הערה שיש בתוכה הערה לא יכולה להיות כותרת צד
 * @param {any} doc @param {string} fromId @param {string} toId @param {Scope} [scope] */
export function notesOfType(doc, fromId, toId, { from = 0, to = Infinity } = {}) {
  const found = [],
    side = docState.sys(toId).role === 'side'
  let skipped = 0
  if (fromId === toId) return { found, skipped }
  doc.descendants((node, pos) => {
    if (node.type.name !== 'note') return true
    if (inlineChange(node, 'del')) return false
    if (node.attrs.sys === fromId && pos >= from && pos + node.nodeSize <= to) {
      if (side && hasInner(node)) skipped++
      else found.push({ node, pos })
    }
    return false
  })
  return { found, skipped }
}

/** @param {string} fromId @param {string} toId @param {Scope} [scope] */
export function changeNoteType(fromId, toId, scope = {}) {
  if (docState.activeInner) closeNote(docState.activeInner)
  const view = docState.view
  if (!notesOfType(view.state.doc, fromId, toId, scope).found.length) return 0
  readyNoteType(toId)
  const { state } = view,
    { found } = notesOfType(state.doc, fromId, toId, scope),
    tr = state.tr
  // look הוא עיצוב של כותרת צד אחת, ואין לו משמעות בסוג אחר
  for (const { node, pos } of found) tr.setNodeMarkup(pos, null, { ...node.attrs, sys: toId, look: null })
  view.dispatch(ownStep(tr))
  return found.length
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
