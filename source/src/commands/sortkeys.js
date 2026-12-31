// @ts-check
// ערכים למיון (commands/sort.js): טקסט, מספר שבתחילת השורה ותאריך – לועזי במספרים או בשם החודש, או עברי
import { parseGematria } from '../shared/gematria.js'

const collator = new Intl.Collator('he', { numeric: true, sensitivity: 'base' })
const MONTHS = 'ינואר פברואר מרץ אפריל מאי יוני יולי אוגוסט ספטמבר אוקטובר נובמבר דצמבר'.split(' ')
// מתשרי. באדר של שנה מעוברת – אדר א׳ לפני אדר ב׳, ושניהם אחרי שבט
const HEBREW = [
  'תשרי',
  'חשוון|מרחשוון|חשון',
  'כסלו',
  'טבת',
  'שבט',
  'אדר',
  'ניסן',
  'אייר',
  'סיוון|סיון',
  'תמוז',
  'אב',
  'אלול'
]
const MONTH_DAYS = 31, // תאריך הוא רק סדר, ולכן כל חודש ארוך באותה מידה
  YEAR_DAYS = 12.5 * MONTH_DAYS
const inOrder = (year, month, day) => year * YEAR_DAYS + month * MONTH_DAYS + day
const fullYear = y => (y >= 100 ? y : y < 50 ? 2000 + y : 1900 + y)

/** @param {string} text @returns {number} NaN – לא מספר */
const numberIn = text => Number(text.match(/^[+-]?(?:\d+\.?\d*|\.\d+)/)?.[0] ?? NaN)

/** @param {string} text @returns {number} מקום בסדר הזמנים; NaN – לא תאריך */
export function dateIn(text) {
  const iso = /\b(\d{4})[-./](\d{1,2})[-./](\d{1,2})\b/.exec(text)
  if (iso) return inOrder(+iso[1], +iso[2] - 1, +iso[3])
  const usual = /\b(\d{1,2})[-./](\d{1,2})[-./](\d{4}|\d{2})\b/.exec(text)
  if (usual) return inOrder(fullYear(+usual[3]), +usual[2] - 1, +usual[1])
  const named = new RegExp(`(\\d{1,2})\\s+[בל]?(${MONTHS.join('|')}),?\\s+(\\d{4})`).exec(text)
  if (named) return inOrder(+named[3], MONTHS.indexOf(named[2]), +named[1])
  return hebrewDate(text)
}
function hebrewDate(text) {
  const names = HEBREW.join('|'),
    m = new RegExp(`(?:([א-ת״׳"']{1,4})\\s+)?[בל]?(${names})(?:\\s+(א|ב)['׳])?\\s+ה?['׳]?(ת[א-ת״׳"']{1,6})`).exec(text)
  if (!m) return NaN
  const [, day, month, adar, year] = m,
    at = HEBREW.findIndex(x => x.split('|').includes(month)),
    count = parseGematria(year)
  if (!count) return NaN
  // השנה העברית מתחילה בתשרי, בערך בספטמבר של השנה הלועזית שלפניה
  return inOrder(count + 1239, 8 + at + (adar === 'ב' ? 0.5 : 0), (day && parseGematria(day)) || 0)
}

const VALUES = { number: numberIn, date: dateIn }
/** אפשר למיין את הטקסטים האלה לפי הסוג? ריק מותר תמיד @param {string[]} texts @param {string} type */
export const sortable = (texts, type) => !VALUES[type] || texts.every(t => !t || Number.isFinite(VALUES[type](t)))

/** סדר שני טקסטים; ריק – אחרון, בכל כיוון @param {string} a @param {string} b @param {{ type: string, desc: boolean }} key */
export function compareBy(a, b, { type, desc }) {
  if (!a || !b) return a ? -1 : b ? 1 : 0
  const value = VALUES[type],
    order = value ? value(a) - value(b) : collator.compare(a, b)
  return desc ? -order : order
}
