// @ts-check
// פסקת כיתוב לתמונה או לטבלה: תווית ומספר שמתעדכן (צומת seq), או טקסט חופשי.
import { newId } from '../util.js'
import { capBody, capHead, isNumbered } from './captions.js'
import { schema } from './schema.js'

/** @param {any} meta @param {boolean} above */
function attrsFor(meta, above) {
  const { para } = meta.styles,
    own = meta.word && Object.keys(para).find(k => /^(caption|כיתוב)/i.test(para[k].word || para[k].name || ''))
  const base = { id: newId(), keepNext: above || null }
  if (own) return { ...base, style: own }
  const size = (para[meta.settings.defaultStyle] || para.body)?.size || 12
  return {
    ...base,
    align: 'center',
    // בקובץ Word גודל הפסקה נשמר רק בסגנון
    size: meta.word ? null : Math.round(size * 1.7) / 2,
    // סגנון הגוף יכול להזיח ולהדגיש מילים ראשונות; בכיתוב לא
    firstIndent: 0,
    lead: 0,
    indent2: false,
    numbered: false
  }
}

/** @param {any} meta @param {{ label: string, fmt: string, chap: boolean, n: string }} cap @param {string} body @param {boolean} above */
export function captionPara(meta, cap, body, above) {
  return schema.nodes.paragraph.create(attrsFor(meta, above), [
    schema.text(cap.label + ' '),
    schema.nodes.seq.create(cap),
    ...(body ? [schema.text(': ' + body)] : [])
  ])
}

/** הכיתוב של תמונה, כפסקה לעצמה @param {any} meta @param {any} a מאפייני התמונה */
export function pictureCaptionPara(meta, a) {
  if (!isNumbered(a)) return schema.nodes.paragraph.create(attrsFor(meta, false), schema.text(a.caption))
  const { label, fmt, chap, n, above } = a.cap
  return captionPara(meta, { label, fmt, chap, n }, capBody(a.caption.slice(capHead(a.cap).length)), above)
}
