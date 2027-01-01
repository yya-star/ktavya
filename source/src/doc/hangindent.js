// @ts-check
// הזחה תלויה לפי הטקסט: כל השורות, מהשנייה ואילך, מתחילות מתחת למילה שאחרי דיבור המתחיל, או שאחרי תו לבחירה.
// הערך נשמר ב־indent2 שבפסקה או בסגנון, ולכן כל מה שמבטל הזחה מיוחדת מבטל גם אותו:
// 'lead' – סוף דיבור המתחיל; 'to:' ואחריו התווים; true – רק השורה השנייה, עד המילה השנייה
import { leadStop } from './leadto.js'

const TO = 'to:',
  MOST_CHARS = 10
export const HANG_LEAD = 'lead'
/** @param {string} chars */
export const hangTo = chars => TO + chars

/** @param {any} value @returns {{ lead: boolean, chars: string } | null} null – לא הזחה כזו */
export function hangOf(value) {
  if (value === HANG_LEAD) return { lead: true, chars: '' }
  if (typeof value !== 'string' || !value.startsWith(TO)) return null
  const chars = value.slice(TO.length)
  return chars.trim() && chars.length <= MOST_CHARS ? { lead: false, chars } : null
}

/**
 * תחילת המילה שמתחתיה עומדות השורות
 * @param {string} text טקסט הפסקה
 * @param {any} value
 * @param {number} leadEnd סוף דיבור המתחיל בטקסט; 0 – אין
 * @returns {number} ‎-1: אין דיבור המתחיל, התו לא נמצא או שאין אחריו טקסט
 */
export function hangStart(text, value, leadEnd) {
  const hang = hangOf(value)
  if (!hang) return -1
  let at = hang.lead ? leadEnd || -1 : leadStop(text, hang.chars)
  if (at < 0) return -1
  while (at < text.length && /\s/.test(text[at])) at++
  return at < text.length ? at : -1
}

/**
 * הטקסט שלפני ההזחה, לקירוב ב־Word: החלק של דיבור המתחיל ומה שאחריו
 * @param {import('prosemirror-model').Node} node
 * @param {any} value
 * @param {number} leadTo סוף דיבור המתחיל בתוכן הפסקה; 0 – אין
 * @returns {[string, string] | null}
 */
export function hangPrefix(node, value, leadTo) {
  let text = '',
    leadEnd = 0
  node.forEach((child, off) => {
    if (!child.isText) return
    if (leadTo > off) leadEnd = text.length + Math.min(leadTo - off, child.nodeSize)
    text += child.text
  })
  const at = hangStart(text, value, leadEnd)
  return at < 0 ? null : [text.slice(0, Math.min(leadEnd, at)), text.slice(Math.min(leadEnd, at), at)]
}
