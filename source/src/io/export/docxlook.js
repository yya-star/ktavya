// @ts-check
// העיצוב שבסגנון פסקה או כותרת (doc/docstyles.js styleLookCSS) – ב־Word: על הריצות ובסגנונות הכותרת
import { HEADING_LH } from '../../doc/docstyles.js'

const hex = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c.slice(1).toUpperCase() : null)

/** @type {Record<string, string>} */
const WORD_LANG = {
  he: '<w:lang w:bidi="he-IL"/>',
  yi: '<w:lang w:bidi="yi-Hebr"/>',
  en: '<w:lang w:val="en-US" w:bidi="en-US"/>'
}

/** מאפייני הריצה של הסגנון, לפי מפתחות RPR_KEYS. em – גודל הגופן בנקודות @param {any} st @param {number} em */
export function lookProps(st, em) {
  /** @type {Record<string, string>} */
  const r = {}
  if (!st || st.word) return r
  if (st.bold) r.b = '<w:b/><w:bCs/>'
  if (st.italic) r.i = '<w:i/><w:iCs/>'
  if (st.underline) r.u = '<w:u w:val="single"/>'
  if (hex(st.color)) r.color = `<w:color w:val="${hex(st.color)}"/>`
  if (st.track) r.spacing = `<w:spacing w:val="${Math.round((st.track / 1000) * em * 20)}"/>`
  if (st.lang === 'none') r.noProof = '<w:noProof/>'
  else if (WORD_LANG[st.lang]) r.lang = WORD_LANG[st.lang]
  return r
}

/** אותם מאפיינים כטקסט, לסגנון כותרת; size – תגיות הגודל, שמקומן באמצע
 * @param {any} st @param {boolean} bold @param {string} size */
export function lookRunProps(st, bold, size) {
  const r = lookProps({ ...st, bold: st.bold ?? bold }, st.size || 12)
  return (
    (r.b || '') +
    (r.i || '') +
    (r.noProof || '') +
    (r.color || '') +
    (r.spacing || '') +
    size +
    (r.u || '') +
    (r.lang || '')
  )
}

/** הריווח של סגנון הכותרת @param {any} h */
export function styleSpacing(h) {
  const line = h.lh ? ` w:line="${Math.round((h.lh / HEADING_LH) * 240)}" w:lineRule="auto"` : ''
  return `<w:spacing w:before="${Math.round((h.spaceBefore ?? 12) * 20)}" w:after="${Math.round((h.spaceAfter ?? 6) * 20)}"${line}/>`
}
