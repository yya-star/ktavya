// @ts-check
// צורות של עיטור (compose.js) כ־SVG
import { okColor } from '../doc/colors.js'
import { writePath } from './path.js'

export const INK = '#6b4a22' // החום של דפי השער
const n = v => String(Math.round(v * 100) / 100)

/** הגוון הבהיר שנגזר מהצבע, כשלא נבחר אחד. צבע מלא ולא שקיפות, כדי שגם ב־Word ובדפוס הוא יהיה אותו צבע
 * @param {string} color @param {number} [part] כמה מהדרך אל הלבן */
export const lighter = (color, part = 0.55) =>
  '#' +
  [1, 3, 5]
    .map(i => parseInt(color.slice(i, i + 2), 16))
    .map(v =>
      Math.round(v + (255 - v) * part)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')

/** tint – רקע חיוור מאחורי טקסט (עיטורי כותרות ואותיות, flex.js)
 * @param {{ color?: string | null, light?: string | null }} [look]
 * @returns {{ main: string, light: string, tint: string }} */
export function inks({ color, light } = {}) {
  const main = okColor(color, INK)
  return { main, light: okColor(light) || lighter(main), tint: lighter(main, 0.9) }
}

/** @typedef {{ color?: string | null, light?: string | null, min?: number }} Look
 * min – העובי הקטן ביותר של קו, ביחידות של הצורות */
/** המאפיינים של אלמנט path לכל צורה @param {import('./compose.js').Shape[]} shapes @param {Look} [look]
 * @returns {Record<string, string>[]} */
export function shapeAttrs(shapes, { color, light, min = 0 } = {}) {
  const ink = inks({ color, light })
  return shapes.map(({ path, fill, w, tone, round }) => {
    const d = writePath(path)
    if (fill) return { d, fill: ink[tone], 'fill-rule': 'evenodd' }
    return {
      ...{ d, fill: 'none', stroke: ink[tone], 'stroke-width': n(Math.max(min, w)) },
      ...(round ? { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } : {})
    }
  })
}
/** @param {import('./compose.js').Shape[]} shapes @param {Look} [look] */
export const shapesMarkup = (shapes, look) =>
  shapeAttrs(shapes, look)
    .map(
      attrs =>
        `<path ${Object.entries(attrs)
          .map(([k, v]) => `${k}="${v}"`)
          .join(' ')}/>`
    )
    .join('')

/** @param {number} w @param {number} h @param {string} inner */
export const svgOf = (w, h, inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${n(h)}" viewBox="0 0 ${n(w)} ${n(h)}">${inner}</svg>`

/** SVG כתמונת רקע ב־CSS @param {string} svg */
export const svgUrl = svg => `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/%20/g, ' ')}")`
