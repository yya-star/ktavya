// © רושם
// @ts-check
// הערות שהוקלדו ביד: סימן בתוך הטקסט, כמו (א) או [1], ורשימה של אותם סימנים בהמשך. כאן נמצא מה שייך למה.
// ספרייה משותפת: לא תלויה בעורך, במסמך או בדפדפן (docs/shared-libs.md)
import { readGematria } from './gematria.js'
import { inOrder } from './ordered.js'

const NUM = '(?:[א-ת]{1,3}["\'׳״]?[א-ת]?|\\d{1,4})'
const HEAD = new RegExp(`^\\s*([(\\[{]?)(${NUM})([)\\]}.]{1,2})\\s*(?=\\S)`)
const LABEL = new RegExp(`^\\W*?(${NUM})[^א-ת\\w]*$`)
const IN_BODY = ['()', '[]', '{}'].map(([open, close]) => new RegExp(`\\${open}(${NUM})\\${close}`, 'g'))
const FEW = 2 // פחות מזה הוא מקרה
const MOST = 0.6 // איזה חלק מהרשימה צריך להימצא בטקסט
const TAIL = 2 // פסקאות המשך של הערה אחת; יותר מזה הוא כבר טקסט

const kindOf = (/** @type {string} */ t) => (/\d/.test(t) ? '1' : 'א')
const valueOf = (/** @type {string} */ t) => (/^\d+$/.test(t) ? +t : readGematria(t))

/** @typedef {{ text: string, level?: number, label?: string, unit?: number, raised?: [number, number][] }} TypedBlock פסקה אחת:
 *   level – של כותרת; label – המספר האוטומטי של פריט ברשימה, שאינו כתוב בטקסט; unit – פסקאות של אותו פריט;
 *   raised – הקטעים שבכתב עילי
 * @typedef {{ value: number, sign: string, index: number, from: number, paras: number[] }} TypedItem הערה ברשימה:
 *   from – איפה מתחיל הטקסט שלה, אחרי המספר; paras – הפסקאות שלה
 * @typedef {{ value: number, sign: string, index: number, from: number, to: number }} TypedMark סימן בטקסט
 * @typedef {{ items: TypedItem[], marks: TypedMark[], pairs: { item: TypedItem, mark: TypedMark, unsure: boolean }[] }} Typed
 *   unsure – בין הסימן הקודם לבא אחריו יש עוד סימן כזה */

/** הסימן שבראש הפסקה @param {TypedBlock} b */
export function headOf(b) {
  if (b.level) return null
  const m = b.label ? LABEL.exec(b.label) : HEAD.exec(b.text),
    sign = m && (b.label ? m[1] : m[2]),
    value = sign ? valueOf(sign) : 0
  if (!m || !sign || !value || !b.text.trim()) return null
  return b.label
    ? { shape: '#' + kindOf(sign), sign: b.label.trim(), value, from: 0 }
    : { shape: m[1] + kindOf(sign) + m[3], sign: m[0].trim(), value, from: m[0].length }
}

/** ההערות שברשימה אחת @param {TypedBlock[]} blocks @param {ReturnType<typeof headOf>[]} heads @param {number[]} at */
function itemsAt(blocks, heads, at) {
  return at.map((i, n) => {
    const { unit } = blocks[i],
      next = at[n + 1],
      paras = [i]
    let k = i + 1
    if (unit != null) for (; blocks[k]?.unit === unit; k++) paras.push(k)
    else {
      // פסקה בלי מספר שעומדת בין שתי הערות היא המשך של הראשונה
      while (k < (next ?? 0) && paras.length <= TAIL && !blocks[k].level && blocks[k].unit == null) paras.push(k++)
      if (k !== next) paras.length = 1
    }
    const { value, sign, from } = /** @type {NonNullable<ReturnType<typeof headOf>>} */ (heads[i])
    return { value, sign, index: i, from, paras }
  })
}

/** כל הסימנים שבטקסט, לפי הצורה שלהם. סימן בתחילת פסקה הוא מספור שלה, ולא סימן של הערה
 * @param {TypedBlock[]} blocks @param {string} kind @param {Set<number>} own הפסקאות של הרשימה @returns {TypedMark[][]} */
export function marksIn(blocks, kind, own) {
  /** @type {TypedMark[][]} */
  const shapes = [...IN_BODY, null].map(() => [])
  blocks.forEach((b, index) => {
    if (own.has(index)) return
    const add = (/** @type {number} */ shape, /** @type {string} */ sign, /** @type {number} */ from, num = sign) => {
      const value = kindOf(num) === kind && b.text.slice(0, from).trim() ? valueOf(num) : 0
      if (value) shapes[shape].push({ value, sign, index, from, to: from + sign.length })
    }
    IN_BODY.forEach((re, i) => {
      for (const m of b.text.matchAll(re)) add(i, m[0], m.index, m[1])
    })
    for (const [from, to] of b.raised || []) {
      const text = b.text.slice(from, to),
        sign = text.trim()
      // מספר עילי בסוגריים כבר נמצא למעלה
      if (new RegExp(`^${NUM}$`).test(sign)) add(IN_BODY.length, sign, from + text.indexOf(sign))
    }
  })
  return shapes
}

/** מה שייך למה, לפי הסדר @param {TypedItem[]} items @param {TypedMark[]} marks */
export function pairsOf(items, marks) {
  /** @type {Map<number, number[]>} */
  const byValue = new Map()
  marks.forEach((m, i) => byValue.set(m.value, [...(byValue.get(m.value) || []), i]))
  // הסימן תמיד לפני ההערה שלו
  const places = items.map(x => (byValue.get(x.value) || []).filter(i => marks[i].index < x.index)),
    got = inOrder(
      places.map(list => new Map(list.map(i => [i, 1]))),
      marks.length
    ).map(x => x.at)
  let last = -1
  return items.flatMap((item, k) => {
    const at = got[k]
    if (at == null) return []
    const before = last,
      after = got.slice(k + 1).find(x => x != null) ?? marks.length
    last = at
    return [{ item, mark: marks[at], unsure: places[k].some(i => i !== at && i > before && i < after) }]
  })
}

/** הרשימה שהכי הרבה מההערות שלה נמצאו בטקסט, או null @param {TypedBlock[]} blocks לפי הסדר @returns {Typed | null} */
export function findTyped(blocks) {
  const heads = blocks.map(headOf)
  /** @type {Typed | null} */
  let found = null
  for (const shape of new Set(heads.map(h => h?.shape))) {
    const at = shape ? heads.flatMap((h, i) => (h?.shape === shape ? [i] : [])) : []
    if (at.length < FEW) continue
    const items = itemsAt(blocks, heads, at),
      own = new Set(items.flatMap(x => x.paras))
    for (const marks of marksIn(blocks, shape?.includes('1') ? '1' : 'א', own)) {
      if (marks.length < FEW) continue
      const pairs = pairsOf(items, marks)
      if (pairs.length < FEW || pairs.length < items.length * MOST) continue
      if (pairs.length > (found?.pairs.length || 0)) found = { items, marks, pairs }
    }
  }
  return found
}
