// @ts-check
// רקע העמוד: סימן מים, גבולות עמוד, צבע עמוד ומספרי שורות. ההגדרות נשמרות ב־meta.settings.decor, וחלק שחסר בו כבוי.
// אף אחד מהם לא משנה את שבירת השורות או את החלוקה לעמודים, ולכן שינוי בהם מצויר בלי עימוד חוזר (sameFlow).
// הערכים מגיעים גם מקבצים, ומכאן הם יוצאים תמיד מנוקים: לתוך CSS ו־XML נכנס רק מה ש־decorOf החזיר

import { hashString } from '../util.js'

/** @typedef {{ kind: 'text', text: string, font: string, size: number, color: string, soft: boolean, slant: boolean }} TextMark */
/** @typedef {{ kind: 'pic', src: string, w: number, h: number, scale: number, wash: boolean }} PicMark */
/** @typedef {{ style: string, width: number, color: string, sides: string, shadow: boolean, from: 'page' | 'text',
 *   dist: { t: number, r: number, b: number, l: number }, on: 'all' | 'notFirst' | 'first', hf: boolean }} Border */
/** @typedef {{ mode: 'cont' | 'page' | 'section', start: number, by: number, dist: number }} Lines */
/** @typedef {{ mark: TextMark | PicMark | null, border: Border | null, color: { c: string, print: boolean } | null,
 *   lines: Lines | null }} Decor */

/** סימני מים מוכנים: [מזהה הפקודה, הטקסט] @type {[string, string][]} */
export const MARK_PRESETS = [
  ['watermark_draft', 'טיוטה'],
  ['watermark_secret', 'סודי'],
  ['watermark_copy', 'העתק'],
  ['watermark_sample', 'לדוגמה'],
  ['watermark_nocopy', 'לא להעתקה'],
  ['watermark_urgent', 'דחוף']
]
/** @type {TextMark} */
export const TEXT_MARK = {
  kind: 'text',
  text: MARK_PRESETS[0][1],
  font: 'Frank Ruhl Libre',
  size: 0, // 0 – לפי רוחב הטקסט בעמוד
  color: '#c0c0c0',
  soft: true,
  slant: true
}

/** פיקסלים: תמונת סימן המים נשמרת בהגדרות החיבור, ולכן היא מוקטנת */
export const MARK_SIDE = 1400

/** @type {[string, string][]} */
export const BORDER_STYLES = [
  ['single', 'קו רגיל'],
  ['double', 'קו כפול'],
  ['thickthin', 'עבה מבחוץ ודק מבפנים'],
  ['thinthick', 'דק מבחוץ ועבה מבפנים'],
  ['dotted', 'נקודות'],
  ['dashed', 'מקווקו'],
  ['wave', 'גלי']
]
/** מסגרות מעוטרות. ב־Word אין להן מקבילה, ושם נכתב קו כפול @type {[string, string][]} */
export const BORDER_ORNAMENTS = [
  ['corners', 'פינות מרובעות'],
  ['flowers', 'פינות פרחוניות'],
  ['diamonds', 'שרשרת מעוינים'],
  ['meander', 'מאיינדר'],
  ['vine', 'שרשרת עלים']
]
export const isOrnament = style => BORDER_ORNAMENTS.some(([k]) => k === style)
/** @type {Border} */
export const BORDER = {
  style: 'single',
  width: 0.5,
  color: '#000000',
  sides: 'trbl',
  shadow: false,
  from: 'page',
  dist: { t: 24, r: 24, b: 24, l: 24 },
  on: 'all',
  hf: true // במדידה מהטקסט – הגבול מקיף גם את הכותרת העליונה והתחתונה
}
export const MAX_DIST = 31 // כמו ב־Word
export const borderWidths = style => (isOrnament(style) ? [6, 31] : [0.25, 6])

/** @type {Lines} */
export const LINES = { mode: 'cont', start: 1, by: 1, dist: 0 } // dist במ״מ; 0 – אוטומטי

const HEX = /^#[0-9a-f]{6}$/i
const FONT = /^[^<>{};"'\\()\n]{1,80}$/
const PICTURE = /^data:image\/(png|jpe?g|gif);base64,[A-Za-z0-9+/=]+$/
const within = (v, min, max, or) =>
  Number.isFinite(+v) && v !== null && v !== '' ? Math.min(max, Math.max(min, +v)) : or
const oneOf = (v, list, or) => (list.includes(v) ? v : or)
const hex = (v, or) => (HEX.test(v) ? v.toLowerCase() : or)

/** @returns {TextMark | PicMark | null} */
function cleanMark(m) {
  if (m?.kind === 'pic') {
    if (typeof m.src !== 'string' || !PICTURE.test(m.src) || !(+m.w > 0) || !(+m.h > 0)) return null
    return { kind: 'pic', src: m.src, w: +m.w, h: +m.h, scale: within(m.scale, 0, 2000, 0), wash: m.wash !== false }
  }
  // תווי בקרה לא יכולים להיכתב ל־XML
  const text = String(m?.text ?? '')
    .replace(/\p{Cc}/gu, ' ')
    .trim()
    .slice(0, 120)
  if (!text) return null
  return {
    kind: 'text',
    text,
    font: FONT.test(m.font) ? m.font : TEXT_MARK.font,
    size: +m.size ? within(m.size, 8, 400, 0) : 0,
    color: hex(m.color, TEXT_MARK.color),
    soft: m.soft !== false,
    slant: m.slant !== false
  }
}

/** @returns {Border | null} */
function cleanBorder(b) {
  if (!b || typeof b !== 'object') return null
  const style = oneOf(
      b.style,
      [...BORDER_STYLES, ...BORDER_ORNAMENTS].map(([k]) => k),
      'single'
    ),
    [min, max] = borderWidths(style),
    ornate = isOrnament(style),
    sides = ornate ? 'trbl' : [...'trbl'].filter(s => String(b.sides ?? 'trbl').includes(s)).join('')
  if (!sides) return null
  const dist = Object.fromEntries([...'trbl'].map(s => [s, within(b.dist?.[s], 0, MAX_DIST, BORDER.dist[s])]))
  return {
    style,
    width: within(b.width, min, max, min),
    color: hex(b.color, BORDER.color),
    sides,
    shadow: b.shadow === true && sides === 'trbl' && !ornate,
    from: oneOf(b.from, ['page', 'text'], 'page'),
    dist: /** @type {Border['dist']} */ (dist),
    on: oneOf(b.on, ['all', 'notFirst', 'first'], 'all'),
    hf: b.hf !== false
  }
}

/** @returns {Lines | null} */
function cleanLines(l) {
  if (!['cont', 'page', 'section'].includes(l?.mode)) return null
  return {
    mode: l.mode,
    start: Math.round(within(l.start, 1, 32767, 1)),
    by: Math.round(within(l.by, 1, 100, 1)),
    dist: within(l.dist, 0, 50, 0)
  }
}

/** @param {any} raw @returns {Decor} */
export const cleanDecor = raw => ({
  mark: cleanMark(raw?.mark),
  border: cleanBorder(raw?.border),
  color: HEX.test(raw?.color?.c) ? { c: raw.color.c.toLowerCase(), print: raw.color.print === true } : null,
  lines: cleanLines(raw?.lines)
})

/** @type {Decor} */
const NONE = { mark: null, border: null, color: null, lines: null }
/** @type {WeakMap<object, Decor>} */
const cleaned = new WeakMap()
/** הרקע של החיבור, מנוקה. חלק שכבוי – null @param {any} meta @returns {Decor} */
export function decorOf(meta) {
  const raw = meta?.leaflet ? null : meta?.settings?.decor
  if (!raw || typeof raw !== 'object') return NONE
  let got = cleaned.get(raw)
  if (!got) cleaned.set(raw, (got = cleanDecor(raw)))
  return got
}
/** מה שמצויר מאחורי הטקסט (בלי מספרי השורות) @param {Decor} d */
export const hasBackdrop = d => !!(d.mark || d.border || d.color)

/** משנה חלק אחד. תמיד אובייקט חדש, כי decorOf זוכר את הניקוי לפי האובייקט
 * @param {any} meta @param {keyof Decor} part @param {any} value null – מכבה */
export function setDecor(meta, part, value) {
  const next = { ...meta.settings.decor, [part]: value }
  if (value == null) delete next[part]
  if (Object.keys(next).length) meta.settings.decor = next
  else delete meta.settings.decor
}

/** כל הרקע יחד, כמו שנקרא מקובץ Word @param {any} meta @param {Decor} decor */
export function keepDecor(meta, decor) {
  delete meta.settings.decor
  for (const [part, value] of Object.entries(decor)) if (value) setDecor(meta, /** @type {keyof Decor} */ (part), value)
}

/** חתימה של כל חלק: איך הרקע היה בקובץ Word המקורי, כדי לדעת בשמירה מה שונה. חלק כבוי – ''
 * @param {Decor} decor @returns {Record<keyof Decor, string>} */
export const decorMarks = ({ mark, border, color, lines }) => ({
  mark: digest(mark),
  border: digest(border),
  color: digest(color),
  lines: digest(lines)
})
const digest = value => (value ? hashString(JSON.stringify(value)) : '')

/** ההגדרות בלי הרקע: מה שקובע את העימוד @param {any} meta */
export function flowMeta(meta) {
  if (!meta?.settings?.decor) return meta
  const { decor, ...settings } = meta.settings
  return { ...meta, settings }
}
/** שתי גרסאות של ההגדרות (JSON) שנבדלות רק ברקע @param {string} before @param {string} after */
export function sameFlow(before, after) {
  if (before === after || !(before + after).includes('"decor":')) return false
  return JSON.stringify(flowMeta(JSON.parse(before))) === JSON.stringify(flowMeta(JSON.parse(after)))
}

/** האם יש גבול בעמוד @param {Border | null} border @param {number} index מ־0 */
export const borderOn = (border, index) =>
  !!border && (border.on === 'all' || (border.on === 'first') === (index === 0))

/** גודל סימן המים. measure – רוחב הטקסט בגודל אות 1; cw ו־ch – אזור הטקסט בעמוד. הכל באותן יחידות, חוץ מ־size שבנקודות
 * @param {TextMark} mark @param {(mark: TextMark) => number} measure @param {number} cw @param {number} ch
 * @param {number} pt נקודה ביחידות האלה @returns {{ font: number, w: number, h: number }} */
export function textMarkSize(mark, measure, cw, ch, pt) {
  const wide = Math.max(0.3, measure(mark)),
    tall = 1.2
  let font = mark.size * pt
  if (!font) font = mark.slant ? (Math.min(cw, ch) * Math.SQRT2) / (wide + tall) : Math.min(cw / wide, ch / tall)
  return { font, w: font * wide, h: font * tall }
}
/** @param {PicMark} mark @param {number} cw @param {number} ch @param {number} px פיקסל ביחידות האלה */
export function picMarkSize(mark, cw, ch, px) {
  const k = mark.scale ? (mark.scale / 100) * px : Math.min(cw / mark.w, ch / mark.h)
  return { w: mark.w * k, h: mark.h * k }
}
/** רוחב הטקסט של סימן המים בגודל אות 1. בלי דף (בדיקות מחוץ לדפדפן) – הערכה @param {TextMark} mark */
export function markWidth(mark) {
  if (typeof document === 'undefined') return mark.text.length * 0.5
  const pen = document.createElement('canvas').getContext('2d')
  if (!pen) return mark.text.length * 0.5
  pen.font = `100px "${mark.font}", "Frank Ruhl Libre", serif`
  return pen.measureText(mark.text).width / 100
}
