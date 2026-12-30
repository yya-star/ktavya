// @ts-check
// העיצוב של החיבור בעמודים שמוצגים ובשטח המדידה. שניהם באותו מסמך של הדפדפן, ובזמן העימוד העמודים שעל המסך עוד
// בעיצוב הקודם. בלי הפרדה, תכונה שיש רק בעיצוב הקודם (למשל ריווח אותיות שהוסר מהסגנון) הייתה חלה גם על המדידה.
// התיחום ב־@scope ולא בסלקטור: הקדימות של הכללים חייבת להישאר שווה במדידה ובציור
import { docCSS } from '../doc/docstyles.js'
import { userPrefs } from '../ctx/prefs.js'

const MARK = 'data-measure-id'
const isolated = () => 'CSSScopeRule' in globalThis && userPrefs.prefs?.isolateMeasure !== false
let count = 0

/** לעמודים שמוצגים: בכל מקום חוץ משטחי המדידה @param {any} meta */
export const shownCSS = meta =>
  isolated() ? `@scope (:root) to ([${MARK}]){${docCSS(meta, '.pv')}}` : docCSS(meta, '.pv')

/** לשטח המדידה area בלבד @param {any} meta @param {HTMLElement} area */
export function measureCSS(meta, area) {
  if (!isolated()) return docCSS(meta, '.pv')
  const id = String(++count)
  area.setAttribute(MARK, id)
  return `@scope ([${MARK}="${id}"]){${docCSS(meta, '.pv')}}`
}
