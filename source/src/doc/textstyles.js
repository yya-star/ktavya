// @ts-check
// סגנונות טקסט בשם חופשי – כמו סגנון תו ב־Word: גופן, גודל, הדגשה וצבע למילים בתוך פסקה, מעל סגנון הפסקה.
// ההגדרות ב־meta.styles.wchars (מזהה ← הגדרה), והסימון בטקסט הוא wchar. מה שלא הוגדר (null או ריק) נשאר כמו בפסקה
import { schema } from './schema.js'

/** @typedef {{ name: string, font?: string, size?: number | null, bold?: boolean | null, italic?: boolean | null,
 *   underline?: boolean | null, color?: string | null, word?: string }} TextStyle */

/** @returns {{ id: string, name: string, st: TextStyle }[]} */
export const textStyles = meta =>
  Object.entries(meta?.styles?.wchars || {}).map(([id, st]) => ({ id, name: st.name || id, st }))

const LOOK = ['font', 'size', 'bold', 'italic', 'underline', 'color']

/** ההגדרה של סגנון, רק עם מה שנקבע בו */
export function lookOf(st) {
  /** @type {any} */
  const out = {}
  for (const k of LOOK) if (st?.[k] != null && st[k] !== '') out[k] = st[k]
  return out
}

/** השם פנוי? השוואה כמו ב־Word: בלי הבדל בין אותיות גדולות לקטנות */
export function freeName(meta, name, except = '') {
  const key = name.trim().toLowerCase()
  return !!key && !textStyles(meta).some(s => s.id !== except && s.name.trim().toLowerCase() === key)
}

/** מוסיף סגנון ומחזיר את המזהה שלו; המזהה נכנס לשם מחלקה ולמזהה הסגנון ב־Word, ולכן רק אותיות לועזיות וספרות */
export function addTextStyle(meta, st) {
  const all = (meta.styles.wchars ||= {})
  let n = 1
  while (all['t' + n]) n++
  all['t' + n] = { name: st.name.trim(), ...lookOf(st) }
  return 't' + n
}

/** סימון הסגנון שעל הטקסט, או null */
export const textStyleOf = marks => marks.find(m => m.type === schema.marks.wchar)?.attrs.id || null

/** מחיקת סגנון: הטקסט חוזר למראה של הפסקה */
export function removeTextStyle(meta, id, tr) {
  delete meta.styles.wchars[id]
  return tr.removeMark(0, tr.doc.content.size, schema.marks.wchar.create({ id }))
}

export function describeTextStyle(st) {
  const l = lookOf(st)
  return [
    l.font || 'גופן הפסקה',
    l.size && l.size + ' נק׳',
    l.bold && 'מודגש',
    l.italic && 'נטוי',
    l.underline && 'קו תחתון'
  ]
    .filter(Boolean)
    .join(' · ')
}

// סגנונות שהועתקו יחד עם הטקסט לחיבור אחר: שם קיים – הסגנון שבחיבור הזה; שם חדש – הסגנון נוסף אליו
/** @param {any} meta @param {Record<string, TextStyle>} from @param {Iterable<string>} ids @returns {Map<string, string>} */
export function adoptTextStyles(meta, from, ids) {
  const map = new Map()
  for (const id of ids) {
    const st = from?.[id]
    if (!st) continue
    const same = textStyles(meta).find(s => s.name.trim() === (st.name || '').trim())
    map.set(id, same ? same.id : addTextStyle(meta, st))
  }
  return map
}
