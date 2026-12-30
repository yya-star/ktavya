// @ts-check
// צבע כ־#rrggbb. הדפדפן מחזיר צבעים כ־rgb(…), וגם טקסט מודבק מגיע בצורות שונות; המסמך והקובץ של Word צריכים צורה אחת.

const byte = n => Math.max(0, Math.min(255, Math.round(n)))
const join = parts => '#' + parts.map(n => byte(n).toString(16).padStart(2, '0')).join('')

function fromText(value) {
  const v = value.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(v)) return v
  if (/^#[0-9a-f]{3}$/.test(v)) return '#' + [...v.slice(1)].map(c => c + c).join('')
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*([\d.]+)(%?)\s*)?\)$/.exec(v)
  if (!m) return null
  return m[4] && +m[4] === 0 ? '' : join([+m[1], +m[2], +m[3]])
}

/** @type {CanvasRenderingContext2D | null} */
let probe = null
// שמות (yellow) וצורות אחרות – דרך הדפדפן
function fromBrowser(value) {
  probe ||= typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
  if (!probe) return ''
  probe.fillStyle = '#000001'
  probe.fillStyle = value
  const got = String(probe.fillStyle)
  return got === '#000001' ? '' : fromText(got) || ''
}

/** צבע שכבר שמור במסמך: רק #rrggbb עובר, באותיות קטנות, וכל ערך אחר מוחלף ב־or
 * @template T @param {unknown} value @param {T} [or] @returns {string | T} */
export const okColor = (value, or = /** @type {any} */ (null)) =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : or
/** ‎RRGGBB לקובץ Word, או null @param {unknown} value */
export const toWordColor = value => okColor(value)?.slice(1).toUpperCase() || null
/** ‎RRGGBB מקובץ Word → ‎#rrggbb. ‎auto או ערך אחר – ‎or
 * @template T @param {unknown} value @param {T} [or] @returns {string | T} */
export const fromWordColor = (value, or) => okColor('#' + value, or)

/** הצבע כ־#rrggbb באותיות קטנות; '' – לא צבע, או שקוף לגמרי
 * @param {unknown} value @returns {string} */
export function hexColor(value) {
  if (typeof value !== 'string' || !value) return ''
  return fromText(value) ?? fromBrowser(value)
}
