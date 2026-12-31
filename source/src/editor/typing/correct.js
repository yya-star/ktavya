// @ts-check
// תיקון אוטומטי: מה להחליף במה שהוקלד לפני הסמן. כאן רק הזיהוי; הביצוע וצעדי הביטול ב־input.js.
import { capsLockOn } from './capslock.js'
import { afterAbbreviation, keepsCaps } from './exceptions.js'
import { corrections, typingOn } from './prefs.js'

const WORD_CHAR = /[\p{L}\p{N}\p{M}]/u
const LETTERS = /[A-Za-z\u00c0-\u024f]+$/
const ENDS_WORD = /[\s.,:;!?)\]}/־-]/

// גרשיים וגרש נכתבים בכמה צורות, וחלקם מתחלפים בזמן ההקלדה
const plain = text => text.replace(/[״“”„]/g, '"').replace(/[׳‘’]/g, "'")

/** @type {{ sig: string, table: Map<string, string>, longest: number }} */
let index = { sig: '', table: new Map(), longest: 0 }
function tableIndex() {
  const list = corrections(),
    sig = JSON.stringify(list)
  if (sig !== index.sig) {
    const table = new Map(list.map(([key, value]) => [plain(key), value]))
    index = { sig, table, longest: Math.max(0, ...[...table.keys()].map(k => k.length)) }
  }
  return index
}

/** מפתח שנגמר בסימן ולא באות, ואינו תחילה של מפתח ארוך יותר, מוחלף ברגע שהוקלד */
const isInstant = (key, table) =>
  !WORD_CHAR.test(key.at(-1)) && ![...table.keys()].some(other => other.length > key.length && other.startsWith(key))

function replacementOf(text, table, longest, instant) {
  for (let size = Math.min(longest, text.length); size > 0; size--) {
    const typed = text.slice(-size),
      lower = typed.toLowerCase(),
      key = table.has(typed) ? typed : table.has(lower) ? lower : ''
    if (!key || isInstant(key, table) !== instant) continue
    // לא באמצע מילה, ולא חלק מרצף ארוך יותר של אותו סימן
    const before = text.at(-size - 1) || ''
    if (WORD_CHAR.test(key) ? WORD_CHAR.test(before) : before === key[0]) continue
    const value = table.get(key)
    return { size, text: typed !== key && /^\p{Lu}/u.test(typed) ? value[0].toUpperCase() + value.slice(1) : value }
  }
  return null
}

function latinCase(text) {
  const word = LETTERS.exec(text)?.[0]
  if (!word) return null
  const before = text.slice(0, -word.length)
  if (/[\p{L}\p{N}@/._'’-]$/u.test(before)) return null
  if (keepsCaps(word)) return null
  let fixed = word
  if (typingOn('capsLock') && capsLockOn() && /^\p{Ll}\p{Lu}+$/u.test(word))
    fixed = word[0].toUpperCase() + word.slice(1).toLowerCase()
  else if (typingOn('caps2') && /^\p{Lu}{2}\p{Ll}+$/u.test(word))
    fixed = word[0] + word[1].toLowerCase() + word.slice(2)
  else if (
    typingOn('sentence') &&
    /^\p{Ll}/u.test(word) &&
    /(^|[.!?]["”’)]?\s+)["“(]?$/.test(before) &&
    !afterAbbreviation(before.replace(/["“(]$/, ''))
  )
    fixed = word[0].toUpperCase() + word.slice(1)
  return fixed === word ? null : { size: word.length, text: fixed }
}

/** התיקון שמגיע אחרי הקלדת typed ‏('' – Enter): כמה תווים שלפני הסמן מתחלפים, ובמה
 * @param {string} before הטקסט שלפני הסמן, לפני שהתו נכנס @param {string} typed
 * @returns {{ size: number, text: string, withTyped?: boolean } | null} withTyped – גם התו שהוקלד הוא חלק מההחלפה */
export function correctionFor(before, typed) {
  if (typingOn('correct')) {
    const { table, longest } = tableIndex()
    if (typed && !WORD_CHAR.test(typed)) {
      const hit = replacementOf(plain(before + typed), table, longest, true)
      if (hit) return { ...hit, withTyped: true }
    }
    if (!typed || ENDS_WORD.test(typed)) {
      const hit = replacementOf(plain(before), table, longest, false)
      if (hit) return hit
    }
  }
  return !typed || ENDS_WORD.test(typed) ? latinCase(before) : null
}
