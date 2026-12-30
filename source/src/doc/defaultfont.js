// @ts-check
// "קביעה כברירת מחדל" בחלון הגופן: הגופן, הגודל והצבע של הסגנון הרגיל – בחיבור אחד, או בכל מסמך חדש (doc/newdocdesign.js).
// סגנונות פסקה שנראו כמו הסגנון הרגיל ממשיכים להיראות כמוהו, כמו סגנונות שמבוססים על "רגיל" ב־Word.
import { setBodyLook } from './bodylook.js'

/** @typedef {{ font?: string, size?: number, color?: string }} FontLook */

/** רק ערכים תקינים, כי הם נכנסים ל־CSS @param {any} look @returns {FontLook} */
export function cleanLook(look) {
  /** @type {FontLook} */
  const out = {}
  if (typeof look?.font === 'string' && look.font.trim() && !/[";{}<>\\]/.test(look.font)) out.font = look.font.trim()
  if (look?.size >= 4 && look?.size <= 96) out.size = +look.size
  if (look?.color === '' || /^#[0-9a-f]{6}$/i.test(look?.color || '')) out.color = look.color
  return out
}

/** @param {any} meta @param {FontLook} look */
export function setDocumentFont(meta, look) {
  setBodyLook(meta, cleanLook(look))
  return meta
}
