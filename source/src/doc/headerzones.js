// @ts-check
// כותרת עליונה ותחתונה בשלושה אזורים (ימין, מרכז, שמאל).
// P.hfZones = { top: { odd: [ימין, מרכז, שמאל], even, first }, bottom: {...}, looks, pics }. כשהוא מוגדר הוא קובע את
// הכותרות ואת מספר העמוד (שדה {עמוד} באחד האזורים); hdrDiffOddEven ו־hdrFirst חלים גם עליו. אזור הוא טקסט עם שדות,
// ואפשר בו עד שלוש שורות; looks – העיצוב של אזור (מודגש, נטוי, גודל, צבע), pics – תמונה קטנה בתוכו, שניהם לפי zoneKey.
// P.hfPrev – ההגדרות הרגילות שנשמרו, לחזרה. למקטע יכולות להיות כותרות משלו: hf במעבר המקטע (doc/pagenumbers.js)
import { propsOf } from './docprops.js'

export const ZONE_FIELDS = [
  ['{עמוד}', 'מספר העמוד'],
  ['{עמודים}', 'מספר העמודים'],
  ['{פרק}', 'הכותרת הנוכחית'],
  ['{כותרת 1}', 'כותרת 1 הנוכחית'],
  ['{כותרת 2}', 'כותרת 2 הנוכחית'],
  ['{שם}', 'שם החיבור'],
  ['{מחבר}', 'שם המחבר'],
  ['{קובץ}', 'שם הקובץ'],
  ['{תאריך}', 'התאריך היום'],
  ['{תאריך עברי}', 'התאריך העברי היום'],
  ['{שעה}', 'השעה עכשיו']
]
/** @type {Record<string, string>} */
const ZONE_KIND = {
  '{עמוד}': 'page',
  '{עמודים}': 'pages',
  '{פרק}': 'chapter',
  '{כותרת 1}': 'h1',
  '{כותרת 2}': 'h2',
  '{שם}': 'title',
  '{מחבר}': 'author',
  '{קובץ}': 'file',
  '{תאריך}': 'date',
  '{תאריך עברי}': 'hdate',
  '{שעה}': 'time'
}
const ZONE_RE = new RegExp(Object.keys(ZONE_KIND).join('|'), 'g')
export const ZONE_LINES = 3
/** שם המחבר שנקבע בחיבור @param {any} meta */
export const authorOf = meta => propsOf(meta).author || ''

/** @typedef {'top' | 'bottom'} Part @typedef {'odd' | 'even' | 'first'} Kind */
/** @typedef {{ b?: boolean, i?: boolean, size?: number, color?: string }} ZoneLook */
/** @typedef {{ src: string, w: number, h: number }} ZonePic h – הגובה במ״מ, w – הרוחב */

export const zonesOn = P => !!P?.hfZones
/** @param {Part} part @param {Kind} kind @param {number} i 0 – ימין, 1 – מרכז, 2 – שמאל */
export const zoneKey = (part, kind, i) => part + '.' + kind + '.' + i

/** העיצוב של אזור, אחרי ניקוי: הערכים נכנסים ל־CSS ולקובץ Word @param {any} Z P.hfZones @returns {ZoneLook | null} */
export function zoneLook(Z, key) {
  const raw = Z?.looks?.[key]
  if (!raw || typeof raw !== 'object') return null
  /** @type {ZoneLook} */
  const look = {}
  if (raw.b) look.b = true
  if (raw.i) look.i = true
  if (raw.size >= 4 && raw.size <= 72) look.size = +raw.size
  if (/^#[0-9a-f]{6}$/i.test(raw.color || '')) look.color = raw.color
  return Object.keys(look).length ? look : null
}
/** @param {any} Z @param {string} key @returns {ZonePic | null} */
export function zonePic(Z, key) {
  const { src, w, h } = Z?.pics?.[key] || {}
  if (!/^data:image\/(png|jpe?g|gif);base64,[A-Za-z0-9+/=]+$/.test(src || '') || !(h >= 2 && h <= 80 && w > 0))
    return null
  return { src, w: Math.min(+w, 200), h: +h }
}

/** אין בשורה כלום: לא טקסט ולא תמונה @param {any} Z @param {Part} part @param {Kind} kind */
function blank(Z, part, kind) {
  const z = Z?.[part]?.[kind]
  return ![0, 1, 2].some(i => String(z?.[i] || '').trim() || zonePic(Z, zoneKey(part, kind, i)))
}

/** איזו שורה מוצגת בעמוד, או null כשאין בו כלום
 * @param {any} P @param {Part} part @param {{ odd: boolean, first: boolean }} page @returns {Kind | null} */
export function zoneKind(P, part, { odd, first }) {
  const kind = P.hdrFirst && first ? 'first' : !P.hdrDiffOddEven || odd ? 'odd' : 'even'
  return blank(P.hfZones, part, kind) ? null : kind
}
/** השורות שיש להן מקום בהגדרות: גם מה שלא מוצג בעמוד מסוים @param {any} P @returns {Kind[]} */
export const zoneKinds = P => [
  'odd',
  .../** @type {Kind[]} */ (P.hdrDiffOddEven ? ['even'] : []),
  .../** @type {Kind[]} */ (P.hdrFirst ? ['first'] : [])
]

/** האזורים לעמוד: { top: [3] | null, bottom: [3] | null } (null = כלום בעמוד הזה) */
export function zonesFor(P, page) {
  /** @param {Part} part */
  const pick = part => {
    const kind = P.hfZones && zoneKind(P, part, page)
    return kind ? threeOf(P.hfZones, part, kind) : null
  }
  return { top: pick('top'), bottom: pick('bottom') }
}
/** @param {any} Z @param {Part} part @param {Kind} kind @returns {string[]} */
export const threeOf = (Z, part, kind) => [0, 1, 2].map(i => String(Z?.[part]?.[kind]?.[i] || ''))

/** חלקי אזור: טקסט ושדות (kind: text | page | pages | chapter…) – לציור ולייצוא @param {string} tpl */
export function zoneParts(tpl) {
  /** @type {{ kind: string, text?: string }[]} */
  const out = []
  if (!tpl) return out
  let last = 0
  for (const m of tpl.matchAll(ZONE_RE)) {
    if (m.index > last) out.push({ kind: 'text', text: tpl.slice(last, m.index) })
    out.push({ kind: ZONE_KIND[m[0]] })
    last = m.index + m[0].length
  }
  if (last < tpl.length) out.push({ kind: 'text', text: tpl.slice(last) })
  return out
}
/** השדה של סוג, לקריאה מ־Word @param {string} kind */
export const zoneToken = kind => Object.keys(ZONE_KIND).find(token => ZONE_KIND[token] === kind) || ''

/** @param {string} tpl @param {Record<string, string>} ctx ערך לכל סוג של שדה */
export function fillZone(tpl, ctx) {
  return zoneParts(tpl)
    .map(p => (p.kind === 'text' ? p.text : p.kind === 'chapter' ? ctx.chapter || ctx.title || '' : ctx[p.kind] || ''))
    .join('')
    .trim()
}

/** מה שיש באזורים מעבר לשורה אחת בגופן הרגיל, ולכן הגובה שלו לא ידוע מראש @param {any} P */
export function tallZones(P) {
  const Z = P?.hfZones
  if (!Z) return false
  if (Object.values(Z.pics || {}).length || Object.values(Z.looks || {}).some(l => l?.size)) return true
  return ['top', 'bottom'].some(part => Object.values(Z[part] || {}).some(z => z?.some?.(t => /\n/.test(t || ''))))
}

/** ההגדרות הרגילות שמקבילות לאזורים: כותרת כשיש משהו למעלה, ושורה למטה כשיש משהו למטה – כדי שהגוף ישאיר להן מקום
 * @param {any} P @param {any} Z @param {any[]} [others] הכותרות של המקטעים (hf): המקום להן נשמר בכל העמודים */
export function setZones(P, Z, others = []) {
  if (!P.hfZones) P.hfPrev = { header: P.header, pageNum: P.pageNum }
  P.hfZones = Z
  /** @param {Part} part */
  const any = part => [P, ...others].some(p => p.hfZones && zoneKinds(p).some(kind => !blank(p.hfZones, part, kind)))
  P.header = any('top')
  P.pageNum = any('bottom') ? 'bottom-center' : 'none'
}

export function clearZones(P) {
  if (!P.hfZones) return
  if (P.hfPrev) {
    P.header = P.hfPrev.header
    P.pageNum = P.hfPrev.pageNum
  }
  delete P.hfZones
  delete P.hfPrev
}
