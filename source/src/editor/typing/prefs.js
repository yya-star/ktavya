// @ts-check
// העדפות ההקלדה (prefs.typing): טבלת התיקון האוטומטי ומתגי העיצוב בזמן ההקלדה. העדפה אישית, לא חלק מהחיבור.
// נשמר רק ההבדל מהרשימה המובנית (added / removed), כדי שרשימה מורחבת בגרסה הבאה תגיע גם למי שכבר ערך אותה.
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'

/** הרשימה המובנית: מה שהוקלד → מה שנכנס במקומו. רק צירופים שאינם מילה בעברית
 * @type {Record<string, string>} */
export const BUILT_IN = {
  '(c)': '©',
  '(r)': '®',
  '(tm)': '™',
  '...': '…',
  '-->': '→',
  '<--': '←',
  'אלה אם כן': 'אלא אם כן',
  איכשהוא: 'איכשהו',
  בנתיים: 'בינתיים',
  כלשהוא: 'כלשהו',
  כםה: 'כמה',
  לםה: 'למה',
  לפעמיים: 'לפעמים',
  מישהוא: 'מישהו',
  מםנו: 'ממנו',
  משהוא: 'משהו',
  עכשיוו: 'עכשיו',
  שלומ: 'שלום',
  תדוה: 'תודה',
  תשבוה: 'תשובה',
  adn: 'and',
  recieve: 'receive',
  teh: 'the'
}

/** מתגים וברירות המחדל שלהם. מה שמשנה טקסט רגיל כבוי עד שבוחרים בו */
export const SWITCHES = {
  correct: true, // החלפה לפי הטבלה
  caps2: false, // THe → The
  capsLock: false, // cAPS כש־Caps Lock דלוק → Caps
  sentence: false, // אות גדולה בתחילת משפט לועזי
  link: true, // כתובת אתר או דוא״ל → קישור
  rule: true, // --- ואחריו Enter → קו מפריד
  dash: false, // " - " → " – "
  fractions: false, // 1/2 → ½
  quotes: false, // "word" → “word”
  insertKey: false // מקש Insert מחליף בין הוספה לדריסה
}
export const MAX_KEY = 60
export const MAX_VALUE = 2000

export const typingPrefs = () => userPrefs.prefs?.typing || {}
/** @param {keyof typeof SWITCHES} key */
export const typingOn = key => (typeof typingPrefs()[key] === 'boolean' ? typingPrefs()[key] : SWITCHES[key])

/** @param {Record<string, any>} change */
export function saveTyping(change) {
  userPrefs.prefs.typing = { ...typingPrefs(), ...change }
  userPrefs.savePrefs()
  if ('insertKey' in change) events.emit('typing-mode')
}

const isEntry = ([key, value]) =>
  !!key.trim() && key.length <= MAX_KEY && typeof value === 'string' && value.length <= MAX_VALUE
const addedOf = () => Object.fromEntries(Object.entries(typingPrefs().added || {}).filter(isEntry))

/** הטבלה כפי שהיא עכשיו, לפי סדר האלף־בית @returns {Array<[string, string]>} */
export function corrections() {
  const removed = new Set(Array.isArray(typingPrefs().removed) ? typingPrefs().removed : [])
  const table = { ...Object.fromEntries(Object.entries(BUILT_IN).filter(([k]) => !removed.has(k))), ...addedOf() }
  return Object.entries(table).sort(([a], [b]) => a.localeCompare(b, 'he'))
}

/** שמירת טבלה שלמה, כהבדל מהרשימה המובנית @param {Array<[string, string]>} list */
export function saveCorrections(list) {
  const table = new Map(
    list.map(([key, value]) => /** @type {[string, string]} */ ([key.trim(), value])).filter(isEntry)
  )
  saveTyping({
    added: Object.fromEntries([...table].filter(([k, v]) => BUILT_IN[k] !== v)),
    removed: Object.keys(BUILT_IN).filter(k => !table.has(k))
  })
}

/** טקסט לייצוא: שורה לכל תיקון, וטאב בין מה שהוקלד למה שנכנס */
export const correctionsText = () =>
  corrections()
    .map(([key, value]) => key + '\t' + value.replace(/\n/g, ' '))
    .join('\n')

/** קריאה מטקסט: טאב, חץ או סימן שוויון בין השניים @param {string} text @returns {Array<[string, string]>} */
export const parseCorrections = text =>
  text
    .replace(/^\ufeff/, '')
    .split(/\r?\n/)
    .map(line => /^(.+?)(?:\t+| *(?:=>|→|=) *)(.+)$/.exec(line))
    .filter(m => !!m)
    .map(m => /** @type {[string, string]} */ ([m[1].trim(), m[2].trim()]))
    .filter(isEntry)
