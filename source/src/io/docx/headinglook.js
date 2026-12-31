// @ts-check
// כותרת מעוטרת שיצאה מרושם (io/export/docxheading.js): המראה חוזר מהרמז, ומה שנכתב ל־Word במקומו – רווח, הזחה, גבול,
// הצללה ואות גדולה – יורד מהכותרת. מה ששונה ב־Word גובר ונשאר. הטקסט תמיד ממה ש־Word שמר
import { HEADING_DECOS } from '../../doc/model.js'
import { edgesOf } from '../../doc/paraborders.js'

const NEAR = { indent: 0.06, indentEnd: 0.06, lineExact: 0.11, spaceBefore: 0.6, spaceAfter: 0.6 }
/** המאפיינים שנכתבים יחד, ומשתנים ב־Word יחד */
const GROUPS = [
  ['indent', 'indentEnd'],
  ['lineExact'],
  ['spaceBefore'],
  ['spaceAfter'],
  ['align'],
  ['shade'],
  ['edges', 'border', 'borderColor']
]

const sides = attrs =>
  Object.entries(edgesOf(attrs))
    .map(([side, e]) => side + e.style)
    .sort()
    .join()
/** @param {string} key @param {any} now @param {any} put */
function same(key, now, put) {
  if (key === 'edges') return sides(now) === sides(put)
  if (key === 'border' || key === 'borderColor') return true
  if (key in NEAR) return Math.abs((now[key] || 0) - (put[key] || 0)) <= NEAR[key]
  return (now[key] || '') === (put[key] || '')
}

/** @param {Record<string, any>} attrs מה שנקרא מהפסקה; משתנה במקומו @param {any[]} content
 * @param {any} hint ‎{ deco, was, put, track }‎ @returns {any[]} התוכן */
export function headingLook(attrs, content, hint) {
  if (Object.hasOwn(HEADING_DECOS, hint.deco || '')) attrs.deco = hint.deco
  const { was = {}, put = {} } = hint
  for (const group of GROUPS)
    if (group.some(k => k in was) && group.every(k => same(k, attrs, put)))
      for (const k of group) attrs[k] = was[k] ?? null
  if (!hint.track) return content
  return content.map(c =>
    c.isText
      ? c.mark(c.marks.filter(m => m.type.name !== 'letterspace' || Math.abs(m.attrs.pt - hint.track) > 0.06))
      : c
  )
}
