// © רושם
// @ts-check
// העיטור של דף שער: מה נשמר בצומת (attrs.art), ואיך הוא נפרס על שטח הטקסט של העמוד – הציור, והמקום שנשאר לטקסט.
// המסך (layout/decor/title.js) ו־Word (io/export/docxtitle.js) משתמשים באותה פריסה
import { okColor } from '../color.js'
import { openingOf, ornamentShapes, pieceSize } from './compose.js'
import { ORNAMENT_ID } from './format.js'
import { ornament } from './registry.js'
import { INK } from './svg.js'

/** frame – מסגרת, שער או פינות (מזהה עיטור); size – עובי המסגרת או רוחב הפינה במ״מ; head, tail – עיטור בראש ובסיום;
 * color, light – הצבע והגוון הבהיר (בלעדיו – נגזר מהצבע); place – הטקסט בראש העמוד או פרוש לכל גובהו (רגיל: באמצע)
 * @typedef {{ frame?: string, size?: number, head?: string, tail?: string, color?: string, light?: string,
 *   place?: 'top' | 'spread' }} TitleArt */
/** @typedef {{ top: number, bottom: number, side: number }} Inset */
/** @typedef {{ shapes: import('./compose.js').Shape[], inset: Inset, place: 'top' | 'center' | 'spread',
 *   color: string, light: string | null }} TitlePlan */

export const FRAME_KINDS = /** @type {const} */ (['frame', 'gate', 'corner'])
export const HEAD_KINDS = /** @type {const} */ (['headpiece', 'divider', 'medallion'])
export const TAIL_KINDS = /** @type {const} */ (['tailpiece', 'divider', 'medallion'])

/** רק שדות תקינים, ורק מה שנקבע; null – אין עיטור. מזהה שהגרסה הזאת לא מכירה נשמר, ופשוט לא מצויר
 * @param {any} raw @returns {TitleArt | null} */
export function cleanArt(raw) {
  if (!raw || typeof raw !== 'object') return null
  /** @type {Record<string, any>} */
  const out = {}
  for (const k of ['frame', 'head', 'tail']) if (typeof raw[k] === 'string' && ORNAMENT_ID.test(raw[k])) out[k] = raw[k]
  for (const k of ['color', 'light']) if (okColor(raw[k])) out[k] = okColor(raw[k])
  if (raw.size != null && Number.isFinite(+raw.size) && +raw.size > 0) out.size = Math.min(60, Math.max(1, +raw.size))
  if (raw.place === 'top' || raw.place === 'spread') out.place = raw.place
  return Object.keys(out).length ? out : null
}

/** צורות השער הוותיקות: הציור שלהן ב־Word, והריווח שיש להן ב־CSS (04-pages.css) כחלק מרוחב הטקסט: למעלה, בצד, למטה
 * @type {Record<string, { frame?: string, color?: string, pad: [number, number, number], place?: 'top' }>} */
const LOOK_ART = {
  frame: { frame: 'look-frame', pad: [0.09, 0.08, 0.09] },
  gate: { frame: 'look-gate', color: '#5a3d1e', pad: [0.5, 0.28, 0.22], place: 'top' },
  full: { frame: 'look-full', pad: [0.06, 0.04, 0.06] },
  dedication: { frame: 'look-dedication', color: '#8a6a3a', pad: [0.18, 0.1, 0.18] },
  memorial: { frame: 'look-memorial', color: '#222222', pad: [0.2, 0.1, 0.2] },
  section: { pad: [0, 0.12, 0] }
}
const AIR = 5 // מ״מ בין העיטור לטקסט
const SMALL_PAGE = 105 // רוחב הטקסט במ״מ שמתחתיו המסגרת קטנה

/** @param {{ look?: string, art?: any }} attrs @param {{ w: number, h: number }} room שטח הטקסט של העמוד
 * @param {number} mm מילימטר ביחידות של room @returns {TitlePlan} */
export function titlePlan({ look = 'plain', art: raw }, { w, h }, mm) {
  const art = cleanArt(raw),
    whole = { x: 0, y: 0, w, h }
  if (!art) {
    const { frame, pad = [0, 0, 0], color = INK, place = 'center' } = LOOK_ART[look] || {},
      rec = ornament(frame)
    return {
      shapes: rec ? ornamentShapes(rec, whole, (rec.size || 0) * mm) : [],
      inset: { top: pad[0] * w, side: pad[1] * w, bottom: pad[2] * w },
      ...{ place, color, light: null }
    }
  }
  const frame = known(art.frame, FRAME_KINDS),
    // בעמוד קטן (A6) העובי הרגיל קטן בהתאם, כדי שהמסגרת לא תאכל את המקום של הטקסט
    small = Math.max(0.65, Math.min(1, Math.min(w, h) / (SMALL_PAGE * mm))),
    thick = (art.size || (frame?.size || 0) * small) * mm,
    shapes = frame ? ornamentShapes(frame, whole, thick) : [],
    open = frame ? openingOf(frame, whole, thick) : whole,
    // בשער המקום של הטקסט נקבע בציור עצמו, וסביב מסגרת נשאר אוויר
    air = frame && frame.kind !== 'gate' ? AIR * mm : 0,
    inner = { x: open.x + air, y: open.y + air, w: open.w - 2 * air, h: open.h - 2 * air },
    inset = { top: inner.y, side: Math.max(inner.x, w - inner.x - inner.w), bottom: h - inner.y - inner.h }
  for (const [id, kinds, end] of /** @type {const} */ ([
    [art.head, HEAD_KINDS, 'top'],
    [art.tail, TAIL_KINDS, 'bottom']
  ])) {
    const rec = known(id, kinds)
    if (!rec || rec.kind === 'frame') continue
    const size = pieceSize(rec, inner.w, mm),
      // עיטור גבוה לא תופס יותר מרבע מהגובה
      k = Math.min(1, (inner.h * 0.25) / size.h),
      box = { w: size.w * k, h: size.h * k },
      y = end === 'top' ? inner.y : inner.y + inner.h - box.h
    shapes.push(...ornamentShapes(rec, { x: inner.x + (inner.w - box.w) / 2, y, ...box }))
    inset[end] += box.h + AIR * mm
  }
  return { shapes, inset, place: art.place || 'center', color: art.color || INK, light: art.light || null }
}
/** @param {string | undefined} id @param {readonly string[]} kinds */
const known = (id, kinds) => {
  const rec = ornament(id)
  return rec && kinds.includes(rec.kind) ? rec : null
}
