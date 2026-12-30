// @ts-check
// מצב דריסה (מקש Insert ב־Word): כל תו שמוקלד מחליף את התו שאחרי הסמן. אות מנוקדת מוחלפת עם הניקוד שלה;
// ציון ביאור, תמונה ומעבר שורה לא נדרסים, ועוגן של ביאור או הערה נשאר על האות החדשה.
import { TextSelection } from 'prosemirror-state'
import { events } from '../../ctx/events.js'
import { graphemeLength } from '../notes/keys.js'
import { typingOn } from './prefs.js'

let on = false
export const overtypeOn = () => on
export function setOvertype(value) {
  on = value
  events.emit('typing-mode')
}

/** מקש Insert, רק כשהוא הופעל בהגדרות @param {KeyboardEvent} event */
export function insertKey(event) {
  if (event.key !== 'Insert' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return false
  if (!typingOn('insertKey')) return false
  setOvertype(!on)
  return true
}

const KEPT = new Set(['anchor', 'comment'])
const isTarget = (/** @type {any} */ state) => on && state.selection.empty && !!state.selection.$from.nodeAfter?.isText

/** @param {any} view @param {string} text מה שהוקלד @returns {boolean} */
export function overtypeInput(view, text) {
  const { state } = view
  // סימן ניקוד נוסף לאות שלפניו ולא מחליף את הבאה
  if (!isTarget(state) || text.length !== 1 || /\p{M}/u.test(text)) return false
  const { $from, from } = state.selection,
    replaced = $from.nodeAfter,
    size = graphemeLength($from, false)
  let marks = state.storedMarks || replaced.marks
  for (const mark of replaced.marks) if (KEPT.has(mark.type.name)) marks = mark.addToSet(marks)
  const tr = state.tr.replaceWith(from, from + size, state.schema.text(text, marks))
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, from + text.length)).scrollIntoView())
  return true
}

/** תו שכבר נכנס (למשל עם תיקון גרשיים): מוחקים את התו הבא, חוץ מאות שיש עליה עוגן @param {any} view */
export function overtypeNext(view) {
  const { state } = view
  if (!isTarget(state)) return
  const { $from, from } = state.selection
  if ($from.nodeAfter.marks.some(m => KEPT.has(m.type.name))) return
  view.dispatch(state.tr.delete(from, from + graphemeLength($from, false)))
}
