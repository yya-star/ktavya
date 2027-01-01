// @ts-check
// הציור של דף שער מעוטר (attrs.art) על המסך, בעמודי הספר ובהדפסה: תמונת רקע של ה־section עצמו, וריווח שמשאיר את הטקסט
// בתוך המסגרת. כך השכבה תמיד מאחורי הטקסט, ומבנה ה־DOM זהה בעורך, בעימוד ובעותקים להדפסה
import { shapesMarkup, svgOf, svgUrl } from '../../shared/ornaments/svg.js'
import { titlePlan } from '../../shared/ornaments/titleart.js'
import { MM } from '../../util.js'

/** @param {HTMLElement} section @param {any} art @param {{ w: number, h: number }} room מידות ה־section בפיקסלים */
export function dressTitle(section, art, room) {
  const { shapes, inset, color, light } = titlePlan({ art }, room, MM)
  section.style.backgroundImage = shapes.length
    ? svgUrl(svgOf(room.w, room.h, shapesMarkup(shapes, { color, light, min: 0.4 })))
    : ''
  section.style.padding = [inset.top, inset.side, inset.bottom].map(v => Math.round(v * 10) / 10 + 'px').join(' ')
}

/** העיטור ששמור על האלמנט (doc/schema.js) @param {HTMLElement} section */
export function artOf(section) {
  try {
    return section.dataset.art ? JSON.parse(section.dataset.art) : null
  } catch {
    return null
  }
}

/** שטח הטקסט של עמוד, בפיקסלים – לפני שיש מה למדוד @param {any} P הדף של החיבור או של המקטע (doc/sections.js pageAt) */
export function titleRoom(P) {
  return { w: (P.w - P.inner - P.outer - (P.gutter || 0)) * MM, h: (P.h - P.top - P.bottom) * MM }
}
