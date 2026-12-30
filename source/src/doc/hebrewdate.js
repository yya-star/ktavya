// @ts-check
// תאריך עברי באותיות: כ׳ בטבת תשפ״ז. החישוב של הדפדפן, לפי היום האזרחי. לא dateStyle: ב־Chrome הוא מחזיר לעברית
// תבנית שגויה
import { gematriaG } from '../util.js'

/** @type {Intl.DateTimeFormat | null} */
let format = null
/** @param {Date} when */
export function hebrewDate(when) {
  format ||= new Intl.DateTimeFormat('he-IL-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' })
  return format
    .formatToParts(when)
    .map(({ type, value }) => (type === 'day' ? gematriaG(+value) : type === 'year' ? gematriaG(+value % 1000) : value))
    .join('')
}
