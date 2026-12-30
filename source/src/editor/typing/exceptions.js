// @ts-check
// חריגים של התיקון האוטומטי באותיות לועזיות, כמו ב־Word: קיצורים שאחרי הנקודה שלהם לא מתחיל משפט, ומילים שהאותיות
// הגדולות שלהן נשארות. נשמר רק ההבדל מהרשימה המובנית (prefs.typing.exceptions), כמו בטבלת ההחלפות.
import { saveTyping, typingPrefs } from './prefs.js'

/** @typedef {'first' | 'caps'} Kind */
/** @type {Record<Kind, string[]>} */
const BUILT_IN = {
  first: 'approx. art. cf. ch. ed. e.g. etc. fig. i.e. no. p. pp. sec. v. vol. vs.'.split(' '),
  caps: 'CDs DVDs IDs OKs PCs PDFs TVs URLs iOS iPad iPhone macOS'.split(' ')
}
export const MAX_WORD = 40

/** @param {Kind} kind @returns {{ added: string[], removed: string[] }} */
function own(kind) {
  const saved = typingPrefs().exceptions?.[kind],
    words = list => (Array.isArray(list) ? list.filter(w => typeof w === 'string' && w && w.length <= MAX_WORD) : [])
  return { added: words(saved?.added), removed: words(saved?.removed) }
}

/** הרשימה כפי שהיא עכשיו @param {Kind} kind @returns {string[]} */
export function exceptions(kind) {
  const { added, removed } = own(kind)
  return [...new Set([...BUILT_IN[kind].filter(w => !removed.includes(w)), ...added])].sort((a, b) =>
    a.localeCompare(b, 'en')
  )
}
/** @param {Kind} kind @param {string[]} list */
function save(kind, list) {
  saveTyping({
    exceptions: {
      ...typingPrefs().exceptions,
      [kind]: {
        added: list.filter(w => !BUILT_IN[kind].includes(w)),
        removed: BUILT_IN[kind].filter(w => !list.includes(w))
      }
    }
  })
}
/** הצורה שנשמרת: לקיצור מוסיפים את הנקודה שבסופו @param {Kind} kind @param {string} text */
export const cleanWord = (kind, text) => {
  const word = text.trim()
  return kind === 'first' && word ? word.toLowerCase().replace(/\.*$/, '.') : word
}
/** @param {Kind} kind @param {string} word */
export const addException = (kind, word) => save(kind, [...exceptions(kind), word])
/** @param {Kind} kind @param {string} word */
export const removeException = (kind, word) =>
  save(
    kind,
    exceptions(kind).filter(w => w !== word)
  )

/** המשפט לא התחיל: לפני המילה יש קיצור מהרשימה @param {string} before */
export function afterAbbreviation(before) {
  const last = /(\S+)\s+$/.exec(before)?.[1]?.replace(/^["“(]+/, '')
  return !!last && exceptions('first').includes(last.toLowerCase())
}
/** @param {string} word */
export const keepsCaps = word => exceptions('caps').includes(word)
