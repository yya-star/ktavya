// @ts-check
// "קביעה כברירת מחדל" בחלון הגופן: הגופן, הגודל והצבע של הסגנון הרגיל – בחיבור אחד, או בכל מסמך חדש (prefs.newDocFont).
// סגנונות פסקה שנראו כמו הסגנון הרגיל ממשיכים להיראות כמוהו, כמו סגנונות שמבוססים על "רגיל" ב־Word.
import { userPrefs } from '../ctx/prefs.js'

/** @typedef {{ font?: string, size?: number, color?: string }} FontLook */
const KEYS = /** @type {const} */ (['font', 'size', 'color'])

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
  const styles = meta.styles.para,
    base = styles[meta.settings.defaultStyle || 'body'] || styles.body,
    before = { ...base },
    next = cleanLook(look)
  for (const key of KEYS) {
    if (next[key] === undefined) continue
    for (const st of Object.values(styles)) if ((st[key] || '') === (before[key] || '')) st[key] = next[key] || null
  }
  return meta
}

/** הגופן שנבחר לכל מסמך חדש, כשנבחר @param {any} meta */
export const applyNewDocFont = meta =>
  userPrefs.prefs?.newDocFont ? setDocumentFont(meta, userPrefs.prefs.newDocFont) : meta
