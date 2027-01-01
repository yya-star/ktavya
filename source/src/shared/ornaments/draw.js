// © רושם
// @ts-check
// הכניסה לספריית העיטורים: עיטור לפי המזהה שלו, כ־SVG שלם. בלי דפדפן ובלי עורך. המידות במ״מ
import { CAP_LOOKS } from './data/caps.js'
import { HEAD_LOOKS } from './data/heads.js'
import { ornamentShapes, pieceSize } from './compose.js'
import { flexShapes } from './flex.js'
import { num } from './path.js'
import { ornament, ornamentsOf } from './registry.js'
import { shapesMarkup } from './svg.js'

/** @typedef {{ color?: string | null, light?: string | null }} Ink */

const svgMm = (w, h, inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${num(w)}mm" height="${num(h)}mm" viewBox="0 0 ${num(w)} ${num(h)}">${inner}</svg>`

/** עיטור מהספרייה. מסגרת, שער ופינות ממלאים את כל השטח; שאר העיטורים מקבלים את הגובה שלהם לפי הרוחב שבשטח.
 * null – אין עיטור כזה
 * @param {string} id @param {{ w: number, h: number }} room @param {Ink} [ink] @returns {string | null} */
export function ornamentSvg(id, { w, h }, ink) {
  const rec = ornament(id)
  if (!rec) return null
  const around = ['frame', 'gate', 'corner'].includes(rec.kind),
    size = around || rec.kind === 'frame' ? { w, h } : pieceSize(rec, w, 1),
    thick = rec.kind === 'frame' || rec.kind === 'corner' ? rec.size || 0 : 0
  return svgMm(size.w, size.h, shapesMarkup(ornamentShapes(rec, { x: 0, y: 0, ...size }, thick), ink))
}

/** עיטור של כותרת (head) או מסגרת של אות פתיחה (cap), סביב תיבה. letter – גודל האות. אותו מזהה יכול להיות בשניהם
 * @param {'head' | 'cap'} kind @param {string} id @param {{ w: number, h: number, letter: number }} box @param {Ink} [ink] @returns {string | null} */
export function lookSvg(kind, id, { w, h, letter }, ink) {
  const look = (kind === 'head' ? HEAD_LOOKS : CAP_LOOKS).find(x => x.id === id)
  return look ? svgMm(w, h, shapesMarkup(flexShapes(look.parts, { w, h }, letter / 100), ink)) : null
}

/** כל מה שמוצע לבחירה @returns {{ id: string, name: string, kind: string }[]} */
export const choices = () => [
  ...ornamentsOf('frame', 'gate', 'corner', 'headpiece', 'tailpiece', 'divider', 'medallion', 'initial'),
  ...HEAD_LOOKS.map(({ id, name }) => ({ id, name, kind: 'head' })),
  ...CAP_LOOKS.map(({ id, name }) => ({ id, name, kind: 'cap' }))
]
