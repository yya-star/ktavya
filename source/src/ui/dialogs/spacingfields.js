// שדות מרווחים שחוזרים בחלונות: בין מילים באחוזים מהרגיל, ובין פסקאות בנקודות או בשורות. בחיבור נשמרות תמיד נקודות
import { el } from '../../util.js'
import { WORD_SPACE, cleanWordSpace } from '../../doc/spacing.js'
import { num, sel } from './controls.js'

/** @param {number | null | undefined} value @param {(v: number | null) => void} set @param {string} [usual] */
export function wordSpaceField(value, set, usual = '100') {
  const field = num(value, v => set(cleanWordSpace(v)), 5, ...WORD_SPACE)
  field.placeholder = usual
  field.setAttribute('aria-label', 'רווח בין מילים, באחוזים מהרגיל')
  return field
}

const CENT = 100 // כשעוברים בין יחידות: עיגול למאית
let unit = 'pt' // הבחירה האחרונה, עד סגירת התוכנה
/** בחירת היחידה לשדות של אותה שורה @returns {HTMLSelectElement} */
export function gapUnits() {
  const units = sel(
    [
      ['pt', 'נק׳'],
      ['line', 'שורות']
    ],
    unit,
    v => (unit = v)
  )
  units.setAttribute('aria-label', 'יחידת המידה של הרווח בין פסקאות')
  return units
}
/** רווח לפני פסקה או אחריה @param {number | null | undefined} value בנקודות @param {(v: number | null) => void} set
 * @param {() => number} line גובה שורה בנקודות @param {HTMLSelectElement} units */
export function gapField(value, set, line, units) {
  let points = value ?? null
  const inPoints = () => units.value === 'pt'
  const field = num(null, v => {
    points = v == null ? null : Math.round(Math.max(0, inPoints() ? v : v * line()) * CENT) / CENT
    set(points)
  })
  const show = () => {
    field.step = inPoints() ? '0.5' : '0.25'
    field.value = points == null ? '' : String(Math.round((inPoints() ? points : points / line()) * CENT) / CENT)
  }
  units.addEventListener('change', show)
  show()
  return field
}
