// @ts-check
// הקשר בין אובייקט מצויר לצומת התמונה שלו: גודל, הוספה לחיבור, עדכון, ושינוי גודל בלי לעוות טקסט וקווים.
import { schema } from '../doc/schema.js'
import { newId } from '../util.js'
import { roomFor, sizeMm } from '../doc/picturesize.js'
import { ImageFigure } from '../editor/figure.js'
import { ImageView } from '../editor/imageview.js'
import { cleanObject } from './model.js'
import { renderObject } from './render.js'

const share = (mm, meta, a) =>
  Math.max(a.wrap === 'inline' ? 0.5 : 5, Math.min(100, Math.round((mm / roomFor(meta, a).w) * 100000) / 1000))

/** האובייקט של תמונה, במידות שבהן היא עומדת עכשיו בחיבור @param {any} a @param {any} meta */
export function objectOf(a, meta) {
  const s = cleanObject(a.shape),
    now = sizeMm(a, ImageFigure.ratio(a) || s.w / s.h, roomFor(meta, a).w),
    k = now.w / s.w
  if (Math.abs(k - 1) < 0.006 && Math.abs(now.h / s.h - 1) < 0.006) return s
  // הגודל של כתב מעוצב נקבע מגודל האותיות
  if (s.kind === 'art') return cleanObject({ ...s, size: s.size * k })
  return cleanObject({ ...s, w: now.w, h: now.h })
}

/** מאפייני הצומת של אובייקט: הציור, והרוחב לפי המידות שלו @param {any} shape @param {any} meta @param {any} [a] */
export async function objectAttrs(shape, meta, a = {}) {
  const made = await renderObject(shape)
  return { ...made, width: share(made.shape.w, meta, a), stretch: 1 }
}

/** ציור מחדש אחרי שינוי גודל @param {any} a @param {any} meta */
export const resizeObject = (a, meta) => objectAttrs(objectOf(a, meta), meta, a)

/** @param {any} view @param {any} attrs מ־objectAttrs @param {number} at */
export function insertObject(view, attrs, at) {
  ImageView.insertNodes(view, [schema.nodes.image.create({ id: newId(), ...attrs })], at)
}
