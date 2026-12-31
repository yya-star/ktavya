// @ts-check
// מידות של תמונה במ״מ. בחיבור נשמר הרוחב כאחוז מרוחב הטקסט, והגובה נגזר מיחס התמונה וממתיחה –
// כאן ההמרה למידות של ממש ובחזרה, לחלון המאפיינים, לדחיסה ולייצוא Word.
import { bodyCols } from './sections.js'
import { turnedBox } from '../editor/picturefx.js'

export const PT_MM = 25.4 / 72
export const PX_MM = 25.4 / 96
const MIN_WIDTH = 5

/** רוחב הטקסט (או הטור) במ״מ
 * @param {any} page @param {number} [cols] @param {number | null} [gap] */
export function textWidth(page, cols = 1, gap = null) {
  const full = page.w - page.inner - page.outer
  return cols > 1 ? (full - (gap || 4) * (cols - 1)) / cols : full
}

/** השטח שהתמונה יכולה לתפוס בחיבור. תמונה בראש העמוד או בתחתיתו – לרוחב כל הטורים
 * @param {any} meta @param {any} a מאפייני התמונה */
export function roomFor(meta, a) {
  const page = meta.layout.page,
    wide = a.anchor === 'top' || a.anchor === 'bottom'
  return {
    w: textWidth(page, wide ? 1 : bodyCols(meta), meta.layout.body.colGap),
    h: Math.max(20, page.h - page.top - page.bottom)
  }
}

const lineOf = a => (a.line ? a.lineW * PT_MM : 0)

/** מידות התמונה עצמה (בלי המסגרת ובלי סיבוב) במ״מ
 * @param {any} a @param {number} ratio רוחב חלקי גובה אחרי חיתוך @param {number} room רוחב הטקסט */
export function sizeMm(a, ratio, room) {
  const w = Math.max(0.5, (room * a.width) / 100 - lineOf(a))
  return { w, h: (w / ratio) * (a.stretch || 1) }
}

/** width ו־stretch לתמונה במידות נתונות. מידה שחורגת מהעמוד מוקטנת, בלי לשנות את הצורה
 * @param {{ w: number, h: number }} size @param {any} a @param {number} ratio @param {{ w: number, h: number }} room */
export function fitSize(size, a, ratio, room) {
  const line = lineOf(a),
    own = Math.max(0.02, Math.min(50, size.w / size.h)),
    turned = turnedBox(a.rot || 0, own),
    k = Math.min(
      1,
      (room.w - line) / size.w, // רוחב התמונה עצמה עד רוחב הטקסט
      (room.w - line) / (size.w * turned.wide),
      (room.h - line) / (size.h * turned.tall)
    )
  // בתוך השורה אפשר גם תמונה קטנטנה, כמו סמל
  const width = Math.max(a.wrap === 'inline' ? 0.5 : MIN_WIDTH, Math.min(100, ((size.w * k + line) / room.w) * 100)),
    stretch = ratio / own
  return {
    width: Math.round(width * 1000) / 1000,
    stretch: Math.abs(stretch - 1) < 0.004 ? 1 : Math.round(stretch * 10000) / 10000
  }
}

/** הגודל הטבעי של החלק שנשאר אחרי החיתוך: פיקסל = 1/96 אינץ׳, כמו ב־Word @param {any} a */
export const naturalMm = a => ({
  w: (a.natW * (100 - (a.cropL || 0) - (a.cropR || 0)) * PX_MM) / 100,
  h: (a.natH * (100 - (a.cropT || 0) - (a.cropB || 0)) * PX_MM) / 100
})
