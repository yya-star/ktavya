// @ts-check
// דחיסת תמונות: כל תמונה מצוירת מחדש ברזולוציה שדרושה לגודל שלה בעמוד. החלק שנחתך יכול לצאת מהקובץ.
import { roomFor, sizeMm } from '../../doc/picturesize.js'
import { ImageFigure } from '../../editor/figure.js'
import { isPicture } from '../../doc/inlinepicture.js'
import { pictureAttrs } from '../../editor/pictureplace.js'
import { docState } from '../../ctx/doc.js'

const RASTER = /^data:image\/(png|jpe?g|webp);base64,/i
const NO_CROP = { cropT: 0, cropR: 0, cropB: 0, cropL: 0 }

/** התמונות שאפשר לדחוס: צילומים וסריקות, לא צורות ולא תמונות נעות @param {any} doc */
export function rasterImages(doc) {
  const out = []
  doc.descendants((node, pos) => {
    if (isPicture(node) && !node.attrs.shape && RASTER.test(node.attrs.src)) out.push({ node, pos })
  })
  return out
}

async function shrink(a, meta, dpi, dropCrop) {
  const img = new Image()
  img.src = a.src
  await img.decode()
  const [w, h] = [img.naturalWidth, img.naturalHeight],
    crop = dropCrop ? a : NO_CROP,
    keep = k => 1 - ((a[k[0]] || 0) + (a[k[1]] || 0)) / 100,
    shown = sizeMm(a, ImageFigure.ratio({ ...a, natW: w, natH: h }), roomFor(meta, a).w)
  // כמה פיקסלים צריך לחלק שרואים, לרוחב ולגובה – לפי הדרישה הגבוהה מביניהם
  const scale = Math.min(
    1,
    Math.max(
      ((shown.w / 25.4) * dpi) / (w * keep(['cropL', 'cropR'])),
      ((shown.h / 25.4) * dpi) / (h * keep(['cropT', 'cropB']))
    )
  )
  const cut = crop.cropT || crop.cropR || crop.cropB || crop.cropL
  if (scale > 0.95 && !cut) return null
  const x = (w * crop.cropL) / 100,
    y = (h * crop.cropT) / 100,
    sw = w - x - (w * crop.cropR) / 100,
    sh = h - y - (h * crop.cropB) / 100,
    canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(sw * scale))
  canvas.height = Math.max(1, Math.round(sh * scale))
  const g = canvas.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, x, y, sw, sh, 0, 0, canvas.width, canvas.height)
  const src = /^data:image\/jpe?g/i.test(a.src) ? canvas.toDataURL('image/jpeg', 0.88) : canvas.toDataURL('image/png')
  // תמונה פשוטה יכולה לגדול בציור מחדש – אז המקור נשאר
  if (src.length >= a.src.length && !cut) return null
  return { src, natW: canvas.width, natH: canvas.height, ...(cut ? NO_CROP : {}) }
}

const bytesOf = src => Math.round((src.length - src.indexOf(',') - 1) * 0.75)

/**
 * דחיסה כשינוי אחד (ביטול אחד מחזיר הכול).
 * @param {any} view @param {{ node: any, pos: number }[]} list @param {{ dpi: number, dropCrop: boolean }} how
 * @returns {Promise<{ changed: number, before: number, after: number } | null>} null – החיבור השתנה בזמן הדחיסה
 */
export async function compressImages(view, list, { dpi, dropCrop }) {
  const doc = view.state.doc,
    meta = docState.meta
  const done = [],
    sum = { changed: 0, before: 0, after: 0 }
  for (const { node, pos } of list) {
    const before = bytesOf(node.attrs.src),
      next = await shrink(pictureAttrs(doc, pos, meta), meta, dpi, dropCrop).catch(() => null)
    sum.before += before
    sum.after += next ? bytesOf(next.src) : before
    if (next) done.push([pos, { ...node.attrs, ...next }])
  }
  sum.changed = done.length
  if (view.isDestroyed || view.state.doc !== doc) return null
  if (done.length) {
    const tr = view.state.tr
    for (const [pos, attrs] of done) tr.setNodeMarkup(pos, null, attrs)
    view.dispatch(tr.setMeta('closeHistory$', true))
  }
  return sum
}
