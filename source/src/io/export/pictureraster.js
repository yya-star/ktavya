// @ts-check
// תמונות ש־Word לא מקבל (צורות ותרשימים ב־SVG, וגם WebP) הופכות ל־PNG לפני הייצוא.
// ההמרה אסינכרונית והכתיבה לא, ולכן מכינים את כל התמונות של החיבור מראש.
import { isPicture } from '../../doc/inlinepicture.js'
import { PX_MM } from '../../doc/picturesize.js'

const WORD_TYPES = /^data:image\/(png|jpe?g|gif);base64,/i
const DPI = 300
const MAX_SIDE = 4000
/** @type {Map<string, string>} */
let made = new Map()

/** התמונה כפי שהיא נכתבת ל־Word @param {string} src */
export const pngOf = src => made.get(src) || src

/** ציור תמונה מכל סוג ל־PNG @param {string} src @param {number} [scale] @returns {Promise<string>} */
export async function toPng(src, scale = 1) {
  const img = new Image()
  img.src = src
  await img.decode()
  const w = img.naturalWidth || 300,
    h = img.naturalHeight || 200,
    k = Math.min(scale, MAX_SIDE / Math.max(w, h)),
    canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * k))
  canvas.height = Math.max(1, Math.round(h * k))
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

/** @param {any} doc */
export async function prepareImages(doc) {
  const next = new Map(),
    wanted = new Map()
  doc.descendants(n => {
    const src = isPicture(n) && n.attrs.src
    if (src && !WORD_TYPES.test(src)) wanted.set(src, /^data:image\/svg/i.test(src) ? DPI * (PX_MM / 25.4) : 1)
  })
  for (const [src, scale] of wanted)
    try {
      next.set(src, made.get(src) || (await toPng(src, scale)))
    } catch (error) {
      console.warn('docx: תמונה לא הומרה', error)
    }
  made = next
}
/** החלפת התמונות המוכנות, לכתיבה שנעצרת באמצע (pausable.js) @param {typeof made} other @returns {typeof made} מה שהיה */
export function swapImages(other) {
  const was = made
  made = other
  return was
}
