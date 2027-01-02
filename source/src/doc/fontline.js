// @ts-check
// גובה שורה בריווח "בודד" של Word: לפי המידות של הגופן עצמו, ולא חלק קבוע מהגודל. נמדד כמו שהדפדפן מצייר, ולכן גם גופן
// חלופי, כשהגופן של המסמך לא מותקן, מקבל את המידות שלו
import { cssFont } from './schema.js'
import { SINGLE_LINE } from './spacing.js'

/** @type {Map<string, number>} */
const known = new Map()
let loaded = -1
const SIZE = 200 // בפיקסלים: מידה גדולה, כדי שהעיגול לא ישפיע

/** כמה מגודל הגופן תופסת שורה בודדת @param {string | null | undefined} font */
export function fontLine(font) {
  if (!font || typeof document === 'undefined' || !document.body) return SINGLE_LINE
  // גופן שעוד לא נטען נמדד לפי החלופי שלו
  const now = [...(document.fonts || [])].filter(f => f.status === 'loaded').length
  if (now !== loaded) known.clear()
  loaded = now
  if (!known.has(font)) {
    const probe = document.createElement('div')
    // בזמן הדפסה כל מה שמחוץ לדפים המודפסים מוסתר, וגופן שנטען אז היה מקבל גובה אפס
    probe.style.cssText = `display:block!important;position:absolute;visibility:hidden;white-space:pre;font-size:${SIZE}px;line-height:normal`
    probe.style.fontFamily = `${cssFont(font)}, "Noto Serif Hebrew", serif`
    probe.textContent = 'x'
    document.body.append(probe)
    const ratio = probe.getBoundingClientRect().height / SIZE
    probe.remove()
    known.set(font, ratio > 0.5 && ratio < 4 ? Math.round(ratio * 1000) / 1000 : SINGLE_LINE)
  }
  return known.get(font) || SINGLE_LINE
}
