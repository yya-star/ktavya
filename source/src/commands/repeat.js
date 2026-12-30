// @ts-check
// חזרה על הפעולה האחרונה (F4 ב־Word): הפקודה, הסגנון, הגופן, הצבע או התו האחרונים חלים שוב, במקום שבו הסמן עכשיו.
// runCommand (commands/keys.js) מדווח על כל פקודה, ונשמרת רק פקודה ששינתה את הטקסט או את העיצוב של ההקלדה הבאה.
// פעולות שלא עוברות בפקודה (רשימת הגופנים, צבע, חלון הגופן והפסקה) מדווחות ב־remember; כמה פעולות שבאות יחד מאותו
// חלון נשמרות כפעולה אחת. פקודה שהשינוי שלה בא אחריה (חלון, או קוד שנטען) נשמרת כשהוא מגיע, והחזרה פותחת את החלון שוב.
import { docState } from '../ctx/doc.js'
import { events } from '../ctx/events.js'
import { V } from './registry.js'

// לא חוזרים על ביטול, על הפעולה עצמה ועל מחיקות ומעברים שאינם עיצוב או הוספה
const NEVER = new Set([
  'undo',
  'redo',
  'repeat_last',
  'cut',
  'note_close',
  'note_delete',
  'format_copy',
  'fixed_format',
  'find',
  'replace'
])

/** @type {Array<() => any>} */
let last = []
/** @type {any} */
let running = null // הפקודה שרצה עכשיו (לשמות של צעדי הביטול, editor/undolist.js)
export const runningCommand = () => running
let depth = 0 // בתוך פקודה: הדיווחים של הפונקציות שהיא קוראת להן מיותרים
let open = false // הפעולות של אותו רגע מצטרפות לאותה קבוצה
let turn = 0 // מתקדם בכל פעולה, כדי שפקודה שמסתיימת באיחור לא תחליף פעולה שבאה אחריה

/** @type {(() => any) | null} */
let waiting = null // הפקודה האחרונה, כשעוד לא שינתה דבר

events.on('doc', tr => {
  if (depth || !waiting || tr?.getMeta('addToHistory') === false) return
  if (tr) last = [waiting] // בלי tr – מעבר למסמך אחר
  waiting = null
})
// מי שחזר לכתוב או לסמן בעצמו – מה שישתנה מעכשיו אינו של הפקודה
for (const type of ['keydown', 'mousedown', 'paste', 'drop'])
  document.addEventListener(
    type,
    e => {
      if (e.target instanceof Element && e.target.closest('.ProseMirror')) waiting = null
    },
    true
  )

/** @param {() => any} action פעולה שאפשר לבצע שוב על הבחירה הנוכחית */
export function remember(action) {
  if (depth) return
  waiting = null
  if (!open) {
    last = []
    open = true
    turn++
    setTimeout(() => (open = false), 0)
  }
  last.push(action)
}

const snapshot = () => ({ tab: docState.tab, doc: docState.view?.state.doc, stored: V()?.state.storedMarks })
const isOn = command => {
  try {
    return command.active ? !!command.active(V().state) : null
  } catch {
    return null
  }
}

/** מריץ פקודה וזוכר אותה אם היא שינתה את הטקסט
 * @param {any} command @param {() => any} run @param {() => any} again הפקודה מחדש, עם כל הבדיקות של המסמך שפתוח אז */
export function tracked(command, run, again) {
  const before = snapshot(),
    wasOn = isOn(command),
    mine = ++turn
  let result
  const outer = running
  running = outer || command
  depth++
  waiting = null
  try {
    result = run()
  } finally {
    running = outer
    depth--
  }
  const check = () => {
    const now = snapshot()
    if (turn !== mine || now.tab !== before.tab) return
    if (NEVER.has(command.id) || command.id.startsWith('note:')) return
    if (now.doc === before.doc && (now.stored === before.stored || !now.stored)) {
      waiting = again
      return
    }
    // הדגשה וכדומה: חוזרים על התוצאה (דלוק או כבוי), לא על ההיפוך
    const on = isOn(command)
    last = [() => (on !== wasOn && isOn(command) === on ? true : again())]
    open = false
  }
  if (result && typeof result.then === 'function') result.then(check, () => {})
  else check()
  return result
}

export function repeatLast() {
  if (!last.length) return false
  depth++
  try {
    for (const action of last) action()
  } finally {
    depth--
  }
  V()?.focus()
  return true
}
