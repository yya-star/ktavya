// "כתיבה בעיצוב קבוע": כשהמתג דלוק, הטקסט שמקלידים מקבל עיצוב קבוע ולא את העיצוב של הטקסט שלידו –
// למשל ביאור בכתב רש״י שמוסיפים בתוך פסקה בכתב רגיל. העיצוב הקבוע נלקח כשמדליקים, ושינוי עיצוב מפורש
// בזמן שהמתג דלוק (Ctrl+B, גופן, סגנון תו – בלי בחירה) מחליף אותו.
import { Plugin, PluginKey } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'

const key = new PluginKey('fixedFormat')
// סימנים שאינם עיצוב – לא עוברים לטקסט החדש
const NOT_FORMAT = new Set(['link', 'comment', 'ins', 'del'])
const formatMarks = marks => (marks || []).filter(m => !NOT_FORMAT.has(m.type.name))

export const fixedFormatOn = () => !!docState.fixedFmt

/** הדלקה או כיבוי; בהדלקה – העיצוב שבסמן נקבע */
export function toggleFixedFormat(view) {
  const { state } = view
  if (docState.fixedFmt) {
    docState.fixedFmt = null
    view.dispatch(state.tr.setStoredMarks(null).setMeta(key, true))
    return false
  }
  const marks = formatMarks(state.storedMarks || state.selection.$from.marks())
  docState.fixedFmt = { marks }
  view.dispatch(state.tr.setStoredMarks(marks).setMeta(key, true))
  return true
}

export const fixedFormatPlugin = new Plugin({
  key,
  appendTransaction(trs, _old, state) {
    const f = docState.fixedFmt
    if (!f || !state.selection.empty) return null
    if (trs.some(t => t.storedMarksSet && !t.docChanged && !t.getMeta(key))) {
      f.marks = formatMarks(state.storedMarks)
      return null
    }
    const cur = state.storedMarks
    if (cur && cur.length === f.marks.length && cur.every((m, i) => m.eq(f.marks[i]))) return null
    // עיצוב מסמן ממסמך אחר (חיבור שהוחלף) לא שייך לכאן
    const marks = f.marks.filter(m => state.schema.marks[m.type.name] === m.type)
    return state.tr.setStoredMarks(marks).setMeta(key, true)
  }
})
