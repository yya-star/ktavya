// @ts-check
// ציור מספרי השורות בשוליים. כמו ב־Word בכתיבה מימין לשמאל: מימין לטקסט, ובטורים – מימין לכל טור
import { MM } from '../../util.js'

/** מספר של שורה, במידות של העמוד בלי הקטנה: top ו־height של השורה, edge – הקצה הימני של הטור מקצה הדף השמאלי,
 * room – הרווח שמימין לטור (השוליים, או הרווח בין הטורים), inner – יש טור מימין
 * @typedef {{ n: number, top: number, height: number, edge: number, room: number, inner: boolean }} Label */

const AUTO = 6.35 * MM // רבע אינץ', כמו ב־Word
const px = v => Math.round(v * 100) / 100 + 'px'

/** הגופן של המספרים: כמו הטקסט הרגיל בחיבור @param {any} meta */
function lookOf(meta) {
  const { para } = meta.styles,
    st = para[meta.settings.defaultStyle] || para.body || {}
  return { font: String(st.font || 'Frank Ruhl Libre').replace(/["<>;{}\\]/g, ''), size: ((+st.size || 12) * 96) / 72 }
}

/** @param {Label[]} labels @param {import('../../doc/pagedecor.js').Lines} conf @param {any} meta
 * @returns {HTMLElement | null} */
export function labelsLayer(labels, conf, meta) {
  if (!labels.length) return null
  const layer = document.createElement('div'),
    { font, size } = lookOf(meta)
  layer.className = 'pgd-lines'
  layer.setAttribute('aria-hidden', 'true')
  Object.assign(layer.style, { fontFamily: '"' + font + '","Frank Ruhl Libre",serif', fontSize: px(size) })
  for (const { n, top, height, edge, room, inner } of labels) {
    const e = document.createElement('i'),
      width = String(n).length * size * 0.52,
      free = Math.max(1, room - width - 1),
      // אוטומטי: רבע אינץ', ובין טורים – באמצע הרווח. בכל מקרה המספר לא יוצא מהמקום שלו
      dist = Math.min(free, conf.dist ? conf.dist * MM : inner ? free / 2 : AUTO)
    // המספר ב־CSS ולא כטקסט: חיפוש, העתקה ומיפוי הלחיצות בעמוד לא רואים אותו
    e.dataset.n = String(n)
    Object.assign(e.style, { top: px(top), left: px(edge + dist), height: px(height), lineHeight: px(height) })
    layer.append(e)
  }
  return layer
}

/** מחליף את שכבת המספרים של עמוד @param {HTMLElement} page @param {HTMLElement | null} layer */
export function putLabels(page, layer) {
  page.querySelector(':scope > .pgd-lines')?.remove()
  if (layer) page.append(layer)
}
