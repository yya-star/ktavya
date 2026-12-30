// ניקוי עיצוב כמו ב־Word: Ctrl+Space – עיצוב התווים, Ctrl+Q – עיצוב הפסקה, והכפתור "ניקוי עיצוב" – שניהם
import { BLOCK_ATTR_KEYS, schema } from '../doc/schema.js'
import { V, def } from './registry.js'
import { spansOf, wordAt } from './textrange.js'

// סימונים שאינם עיצוב – ציון ביאור, קישור, הערת מגיה, שפת ההגהה, שינוי במעקב – נשארים בניקוי עיצוב ובמברשת
const KEEP_MARKS = new Set(['anchor', 'link', 'comment', 'lang', 'ins', 'del'])
export const isLook = mark => !KEEP_MARKS.has(mark.type.name)
const LOOK_MARKS = Object.values(schema.marks).filter(type => !KEEP_MARKS.has(type.name))

export function removeLook(tr, from, to) {
  for (const type of LOOK_MARKS) tr.removeMark(from, to, type)
  return tr
}

// מה שאינו עיצוב ישיר של הפסקה: הזהות והסגנון, הכיוון (לפי השפה), המספור, הטורים, וליטוש העמודים (יש לו ניקוי משלו)
const KEEP_ATTRS = new Set(['id', 'style', 'dir', 'numbered', 'wnum', 'wl', 'cols', 'breakBefore', 'nudge', 'track'])
const LOCAL_KEYS = BLOCK_ATTR_KEYS.filter(key => !KEEP_ATTRS.has(key))

function resetPara(tr, from, to) {
  tr.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true
    const reset = Object.fromEntries(LOCAL_KEYS.map(key => [key, null]))
    if (LOCAL_KEYS.some(key => node.attrs[key] != null)) tr.setNodeMarkup(pos, null, { ...node.attrs, ...reset })
    return false
  })
}

/** בלי בחירה: המילה שהסמן בתוכה, ומחוץ למילה – ההקלדה הבאה */
function resetChars(tr, state) {
  const word = wordAt(state)
  if (!state.selection.empty) for (const [from, to] of spansOf(state.selection)) removeLook(tr, from, to)
  else if (word) removeLook(tr, ...word)
  else return (state.storedMarks || state.selection.$from.marks()).filter(mark => !isLook(mark))
  return null
}

function clear({ chars = false, para = false }) {
  const view = V(),
    { state } = view,
    tr = state.tr
  const typing = chars ? resetChars(tr, state) : state.storedMarks
  if (para) for (const [from, to] of spansOf(state.selection)) resetPara(tr, from, to)
  if (typing) tr.setStoredMarks(typing) // אחרי הצעדים, שמבטלים את העיצוב של ההקלדה הבאה
  view.dispatch(tr)
  return true
}

def('clear_chars', 'ניקוי עיצוב התווים', 'תווים', () => clear({ chars: true }), {
  key: 'Mod-Space',
  icon: '⌫ת',
  desc: 'הגופן, הגודל, הצבע וההדגשה חוזרים לסגנון. הפסקה לא משתנה'
})
def('clear_format', 'ניקוי עיצוב (תווים ופסקה)', 'תווים', () => clear({ chars: true, para: true }), {
  icon: '⌫ע',
  desc: 'הטקסט והפסקה חוזרים להיראות כמו הסגנון שלהם'
})
def('clear_local', 'ניקוי עיצוב הפסקה', 'פסקה', () => clear({ para: true }), {
  key: 'Mod-q',
  icon: '↺¶',
  desc: 'הפסקה חוזרת להיראות כמו הסגנון שלה'
})
