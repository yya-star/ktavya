// © רושם
// @ts-check
// מפריד מצויר: איך עיטור מהספרייה נפרס לרוחב השורה, עם כיתוב או בלעדיו. הפריסה מתוארת ב"פרוסות" לרוחב – חלקים
// בגודל קבוע, וביניהם חלקים שנמתחים. המסך (doc/dividers.js) נותן ל־CSS למתוח אותן, ולכן אותו מפריד מתאים לכל טור;
// Word (io/export/docxdivider.js) מקבל צורה סופית במ״מ
import { okColor } from '../color.js'
import { ornamentShapes } from './compose.js'
import { mapPath, movePath, pathBounds, readPath } from './path.js'
import { ornament } from './registry.js'

/** width – אחוז מרוחב השורה (רק במפריד שנמתח); scale – גודל, 1 = רגיל; under – הכיתוב מתחת ולא באמצע
 * @typedef {{ kind: string, caption: string, color: string | null, width: number | null, scale: number,
 *   under: boolean }} DividerLook */
/** חלק של הציור לרוחב, ביחידות הציור; flex – נמתח @typedef {{ from: number, to: number, flex: boolean }} Slice */
/** ציור לפני שנמתח: הצורות והפרוסות ביחידות הציור @typedef {{ shapes: import('./compose.js').Shape[], slices: Slice[], h: number }} Strip */
/** @typedef {import('./format.js').Piece} Piece */

export const DIVIDER_INK = '#5a4f3f'
/** העיטורים שיכולים לשמש מפריד */
export const DIVIDER_KINDS = /** @type {const} */ (['divider', 'tailpiece', 'headpiece', 'medallion'])
export const SCALES = /** @type {[number, number]} */ ([0.4, 3])
const NORMAL = 60 // מ״מ: רוחב של ציור שלא נקבע לו רוחב

const within = (v, [min, max]) => Math.min(max, Math.max(min, v))
const number = v => (v != null && v !== '' && Number.isFinite(+v) && +v > 0 ? +v : null)

/** ערכים מקובץ או מהדבקה: רק מה שתקין @param {Record<string, any>} attrs @returns {DividerLook} */
export function cleanDivider({ kind, caption, color, width, scale, under }) {
  const share = number(width)
  return {
    kind: String(kind || ''),
    caption: String(caption || '').trim(),
    color: okColor(color),
    width: share && Math.round(within(share, [10, 100])),
    scale: Math.round(within(number(scale) || 1, SCALES) * 100) / 100,
    under: !!under
  }
}
/** העיטור של מפריד, או null למפריד מהסוגים הוותיקים @param {string} kind @returns {Piece | null} */
export function dividerArt(kind) {
  const rec = ornament(kind)
  return rec && rec.kind !== 'frame' && DIVIDER_KINDS.some(k => k === rec.kind) ? rec : null
}
/** איפה הכיתוב: באמצע הקו, מתחת לציור, או בתוך המדליון @param {Piece} rec @param {DividerLook} look */
export const captionPlace = (rec, look) =>
  rec.kind === 'medallion' ? 'in' : rec.kind !== 'divider' || rec.motif || look.under ? 'under' : 'mid'

/** כמה מ״מ יחידת ציור אחת, כשיש לציור גודל משלו. מדליון של שער גדול; בין פסקאות הוא קטן @param {Piece} rec */
export const unitOf = (rec, scale = 1) =>
  (((rec.size || NORMAL) * (rec.kind === 'medallion' ? 0.42 : 1)) / rec.box[0]) * scale
/** ציור שמידתו חלק מהשורה: בלי גודל במ״מ ובלי מתיחה @param {Piece} rec */
export const isShare = rec => !rec.size && !rec.stretch?.x
export const shareOf = (rec, { width, scale }) =>
  Math.min(1, isShare(rec) ? (rec.wide || 0.6) * scale : width ? width / 100 : rec.wide || 0.6)

/** @type {WeakMap<Piece, { whole?: Strip, empty?: Strip, side?: Strip | null }>} */
const strips = new WeakMap()
const cached = (rec, key, make) => {
  const got = strips.get(rec) || {}
  strips.set(rec, got)
  if (!(key in got)) got[key] = make()
  return got[key]
}
/** @param {number[]} cuts @param {[number, number][]} zones @returns {Slice[]} */
const slicesOf = (cuts, zones) =>
  cuts.slice(1).flatMap((to, i) => {
    const from = cuts[i],
      flex = zones.some(z => from >= z[0] && to <= z[1])
    return to - from > 0.01 ? [{ from, to, flex }] : []
  })
/** הציור כולו @param {Piece} rec @returns {Strip} */
export const wholeStrip = rec =>
  cached(rec, 'whole', () => {
    const [w, h] = rec.box,
      zone = rec.stretch?.x,
      /** @type {[number, number][]} */
      zones = !zone ? [] : rec.mirror && zone[1] <= w / 2 ? [zone, [w - zone[1], w - zone[0]]] : [zone]
    return { shapes: ornamentShapes(rec, { x: 0, y: 0, w, h }), slices: slicesOf([0, ...zones.flat(), w], zones), h }
  })
/** מדליון בלי כיתוב: מעוין קטן במקום של הטקסט @param {Piece} rec @returns {Strip} */
export const emptyMedallion = rec =>
  cached(rec, 'empty', () => {
    const { shapes, slices, h } = wholeStrip(rec),
      [x, y] = [rec.box[0] / 2, h * openMiddle(rec)],
      r = (rec.open?.[3] || h) * 0.16
    /** @type {import('./path.js').Seg[]} */
    const path = [['M', x, y - r], ['L', x + r, y], ['L', x, y + r], ['L', x - r, y], ['Z']]
    return { shapes: [...shapes, { path, fill: true, w: 0, tone: 'main', round: false }], slices, h }
  })
/** הצד השמאלי של מפריד עם כיתוב באמצע: מה שמצויר משני הצדדים, בלי המוטיב שבמרכז. null – אין לציור צדדים
 * @param {Piece} rec @returns {Strip | null} */
export const sideStrip = rec =>
  cached(rec, 'side', () => {
    const paths = rec.mirror ? rec.paths.filter(p => !p.once) : [],
      [w, h] = rec.box
    if (!paths.length) return null
    const end = Math.min(w / 2, Math.max(...paths.map(p => pathBounds(readPath(p.d))[2] + (p.w || 0) / 2))),
      zone = rec.stretch?.x && rec.stretch.x[1] <= end ? rec.stretch.x : null,
      shapes = ornamentShapes({ ...rec, mirror: false, stretch: undefined, paths }, { x: 0, y: 0, w, h })
    return { shapes, slices: slicesOf([0, ...(zone || []), end], zone ? [zone] : []), h }
  })
/** הצד הימני: תמונת ראי @param {Strip} strip @returns {Strip} */
export function mirrored({ shapes, slices, h }) {
  const end = slices[slices.length - 1].to,
    flip = ({ from, to, flex }) => ({ from: end - to, to: end - from, flex })
  return {
    shapes: shapes.map(s => ({ ...s, path: movePath(s.path, [-1, 0, 0, 1, end, 0]) })),
    slices: slices.map(flip).reverse(),
    h
  }
}
const sum = (list, of) => list.reduce((all, x) => all + of(x), 0)
/** הרוחב, ביחידות הציור, של מה שלא נמתח @param {Strip} strip */
export const fixedWidth = ({ slices }) => sum(slices, s => (s.flex ? 0 : s.to - s.from))
export const fullWidth = ({ slices }) => sum(slices, s => s.to - s.from)

/** הצורות ברוחב total (באותן יחידות של unit), כשרק הפרוסות הגמישות נמתחות
 * @param {Strip} strip @param {number} total @param {number} unit גודל של יחידת ציור @returns {import('./compose.js').Shape[]} */
export function layStrip({ shapes, slices }, total, unit) {
  const fixed = fixedWidth({ shapes, slices, h: 0 }),
    loose = sum(slices, s => (s.flex ? s.to - s.from : 0)),
    k = loose ? Math.max(0, total / unit - fixed) / loose : 1,
    /** @type {{ from: number, at: number, k: number }[]} */
    starts = []
  let at = 0
  for (const s of slices) {
    starts.push({ from: s.from, at, k: s.flex ? k : 1 })
    at += (s.to - s.from) * (s.flex ? k : 1)
  }
  const place = x => {
    const s = starts.filter(q => x >= q.from).pop() || starts[0]
    return (s.at + (x - s.from) * s.k) * unit
  }
  return shapes.map(s => ({ ...s, w: s.w * unit, path: mapPath(s.path, (x, y) => [place(x), y * unit]) }))
}

// ---------- מדליון עם כיתוב ----------
/** רוחב משוער של כיתוב מודגש, ביחידות של גודל האות; ניקוד לא תופס רוחב */
const emsOf = text => text.replace(/[\u0591-\u05c7]/g, '').length * 0.6 + 0.6
export const CAPTION_LINE = 1.3 // גובה שורה של כיתוב
/** הרוחב שהמדליון צריך כדי שהכיתוב ייכנס למקום שלו (em), ומספר השורות. מה שנמתח מתארך במקום לגדול
 * @param {Piece} rec @param {string} caption @returns {{ ems: number, lines: number }} */
export function medallionRoom(rec, caption) {
  const [w, h] = rec.box,
    [, , ow, oh] = rec.open || [0, 0, w * 0.7, h * 0.7],
    text = emsOf(caption)
  if (rec.stretch?.x) {
    const unit = CAPTION_LINE / oh // שורה אחת ממלאת את הגובה
    return { ems: text + (w - ow) * unit, lines: 1 }
  }
  return [1, 2, 3]
    .map(lines => {
      const longest = lines === 1 ? text : Math.max(text / lines + 1.2, ...caption.split(/\s+/).map(emsOf))
      return { ems: Math.max((longest * w) / ow, (lines * CAPTION_LINE * w) / oh), lines }
    })
    .reduce((a, b) => (b.ems < a.ems * 0.85 ? b : a))
}
/** המרכז של מקום הכיתוב לגובה, כחלק מהגובה @param {Piece} rec */
export const openMiddle = rec => (rec.open ? (rec.open[1] + rec.open[3] / 2) / rec.box[1] : 0.5)
