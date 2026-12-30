// @ts-check
// ערכות סגנון כמו ב־Word: מראה שלם לטקסט, לציטוט, להערות ולכותרות 1–4, שמוחל על כל החיבור בבת אחת. הערכה היא רשימה
// שטוחה של שדות, באותה צורה של looks.js. עיצוב שנקבע ישירות בפסקה, מספור הכותרות ודיבור המתחיל לא משתנים
import { cleanLook } from './layoutstyle.js'
import { setBodyLook } from './bodylook.js'
import { lookOf, setLook } from './looks.js'

const TYPE = ['font', 'size', 'bold', 'italic', 'underline', 'color', 'lh', 'spaceBefore', 'spaceAfter', 'align']
const FRAME = ['track', 'wordSpace', 'border', 'borderColor', 'edges', 'shade', 'indent', 'indentEnd']
/** השדות שהערכה קובעת בסגנון הרגיל, ומשם בסגנונות שנראים כמוהו */
const BODY_KEYS = [...TYPE, 'track', 'wordSpace', 'firstIndent']
const PARA_KEYS = [...TYPE, ...FRAME, 'firstIndent']
const HEADING_KEYS = [...TYPE, ...FRAME, 'deco']
const PARAS = ['body', 'dibur', 'seif', 'source', 'summary', 'note']

const FRANK = 'Frank Ruhl Libre',
  DAVID = 'David Libre',
  NOTO = 'Noto Serif Hebrew',
  RASHI = 'Noto Rashi Hebrew',
  TAAMEY = 'Taamey Frank CLM'

/** @typedef {Record<string, string | number | boolean>} Fields
 * @typedef {{ id: string, name: string, body: Fields, source?: Fields, note?: Fields, heads: Fields[] }} StyleSet */

/** הראשונה היא המראה של חיבור חדש. @type {StyleSet[]} הכותרות – לפי הרמות 1–4, ומה שלא נכתב בהן נלקח מברירת המחדל שב־HEAD */
export const STYLE_SETS = [
  {
    id: 'classic',
    name: 'רושם',
    body: { font: FRANK, size: 13, lh: 1.4, spaceAfter: 2 },
    source: { lh: 1.35 },
    heads: [
      { size: 22 },
      { size: 17, deco: 'lines' },
      { size: 14.5, align: 'right' },
      { size: 13, align: 'right', deco: 'underline' }
    ]
  },
  {
    id: 'office',
    name: 'מסמך משרדי',
    body: { font: DAVID, size: 12, lh: 1.38, spaceAfter: 8 },
    source: { font: DAVID, size: 11.5, italic: true, spaceAfter: 8 },
    heads: [
      { font: DAVID, size: 18, align: 'right', color: '#1f4e79', spaceBefore: 18, spaceAfter: 6 },
      { font: DAVID, size: 15, align: 'right', color: '#2e75b6', spaceBefore: 12, spaceAfter: 4 },
      { font: DAVID, size: 13, align: 'right', color: '#1f4e79', spaceBefore: 10, spaceAfter: 3 },
      { font: DAVID, size: 12, align: 'right', color: '#2e75b6', italic: true, spaceBefore: 8, spaceAfter: 2 }
    ]
  },
  {
    id: 'elegant',
    name: 'אלגנטי',
    body: { font: FRANK, size: 12.5, lh: 1.5, spaceAfter: 5 },
    heads: [
      { size: 24, bold: false, track: 60, spaceBefore: 24, spaceAfter: 14 },
      { size: 17, bold: false, track: 40, spaceBefore: 18, spaceAfter: 8 },
      { size: 14, track: 20, spaceBefore: 12, spaceAfter: 5 },
      { size: 12.5, italic: true, align: 'right', spaceBefore: 8, spaceAfter: 3 }
    ]
  },
  {
    id: 'lines',
    name: 'קווים',
    body: { font: NOTO, size: 11.5, lh: 1.5, spaceAfter: 6 },
    heads: [
      { font: NOTO, size: 20, align: 'right', edges: 'bottom=single,1.5,#404040,3', spaceBefore: 18, spaceAfter: 8 },
      { font: NOTO, size: 15, align: 'right', edges: 'bottom=single,0.5,#7f7f7f,2', spaceBefore: 14, spaceAfter: 6 },
      { font: NOTO, size: 12.5, align: 'right', spaceBefore: 10, spaceAfter: 4 },
      { font: NOTO, size: 11.5, align: 'right', color: '#595959', spaceBefore: 8, spaceAfter: 2 }
    ]
  },
  {
    id: 'shaded',
    name: 'כותרות מוצללות',
    body: { font: DAVID, size: 12.5, lh: 1.42, spaceAfter: 6 },
    source: { font: DAVID, size: 12, spaceAfter: 6 },
    heads: [
      { font: DAVID, size: 19, color: '#ffffff', shade: '#1f4e79', spaceBefore: 16, spaceAfter: 8 },
      { font: DAVID, size: 15, align: 'right', color: '#1f4e79', shade: '#deebf7', spaceBefore: 12, spaceAfter: 6 },
      { font: DAVID, size: 13, align: 'right', color: '#1f4e79', spaceBefore: 10, spaceAfter: 4 },
      { font: DAVID, size: 12.5, align: 'right', underline: true, spaceBefore: 8, spaceAfter: 2 }
    ]
  },
  {
    id: 'torani',
    name: 'ספר תורני',
    body: { font: FRANK, size: 13, lh: 1.32, spaceAfter: 0, firstIndent: 1 },
    source: { font: RASHI, size: 11.5, lh: 1.32, spaceAfter: 0 },
    note: { size: 10 },
    heads: [
      { size: 26, edges: 'top=double,0.75,#404040,4|bottom=double,0.75,#404040,4', spaceBefore: 18, spaceAfter: 12 },
      { size: 18, spaceBefore: 14, spaceAfter: 6 },
      { size: 15, spaceBefore: 10, spaceAfter: 3 },
      { size: 13, align: 'right', spaceBefore: 6, spaceAfter: 0 }
    ]
  },
  {
    id: 'compact',
    name: 'חסכוני',
    body: { font: FRANK, size: 11, lh: 1.25, spaceAfter: 0 },
    source: { font: RASHI, size: 10, lh: 1.25, spaceAfter: 0 },
    note: { size: 9 },
    heads: [
      { size: 16, spaceBefore: 8, spaceAfter: 3 },
      { size: 13.5, spaceBefore: 6, spaceAfter: 2 },
      { size: 12, align: 'right', spaceBefore: 4, spaceAfter: 1 },
      { size: 11, align: 'right', spaceBefore: 3, spaceAfter: 0 }
    ]
  },
  {
    id: 'large',
    name: 'אותיות גדולות',
    body: { font: TAAMEY, size: 17, lh: 1.55, spaceAfter: 6 },
    note: { size: 13 },
    heads: [
      { font: TAAMEY, size: 28, spaceBefore: 20, spaceAfter: 10 },
      { font: TAAMEY, size: 22, spaceBefore: 16, spaceAfter: 8 },
      { font: TAAMEY, size: 19, align: 'right', spaceBefore: 12, spaceAfter: 5 },
      { font: TAAMEY, size: 17, align: 'right', underline: true, spaceBefore: 8, spaceAfter: 3 }
    ]
  }
]
const HEAD = { font: FRANK, align: 'center', deco: 'plain' }

/** כל השדות של ערכה מוכנה; null – בלי ערך @param {StyleSet} set @returns {Record<string, any>} */
export function setFields({ body, source, note, heads }) {
  const base = { align: 'justify', ...body },
    size = Number(body.size),
    /** @type {Record<string, any>} */
    paras = {
      body: base,
      dibur: base,
      seif: { ...base, firstIndent: null }, // בסעיף השורה השנייה היא המוזחת
      source: { ...base, font: RASHI, size: size - 1.5, indent: 1.5, firstIndent: null, ...source },
      summary: { ...base, align: 'center', spaceAfter: Number(body.spaceAfter) + 2, firstIndent: null },
      note: { font: body.font, size: size - 2.5, lh: 1.32, spaceAfter: 0, align: 'justify', ...note }
    }
  const out = {}
  const put = (path, keys, values) => {
    for (const k of keys) out[`${path}.${k}`] = values[k] ?? null
  }
  for (const id of PARAS) put('para.' + id, PARA_KEYS, paras[id])
  heads.forEach((h, i) => put('heading.' + (i + 1), HEADING_KEYS, { ...HEAD, ...h }))
  return out
}

const inSet = path => {
  const [group, id, key] = path.split('.')
  return group === 'heading'
    ? HEADING_KEYS.includes(key)
    : group === 'para' && PARAS.includes(id) && PARA_KEYS.includes(key)
}
/** המראה של החיבור כערכה, לשמירה ולהשוואה @param {any} meta @returns {Record<string, any>} */
export const fieldsOf = meta => Object.fromEntries(Object.entries(lookOf(meta)).filter(([path]) => inSet(path)))

/** החלת ערכה. סגנונות שהמשתמש יצר ונראו כמו הסגנון הרגיל עוברים איתו @param {any} meta @param {Record<string, any>} fields */
export function applyStyleSet(meta, fields) {
  const own = { ...fields }
  for (const id of PARAS) for (const k of PARA_KEYS) own[`para.${id}.${k}`] ??= null
  for (const level of [1, 2, 3, 4]) for (const k of HEADING_KEYS) own[`heading.${level}.${k}`] ??= null
  setBodyLook(meta, Object.fromEntries(BODY_KEYS.map(k => [k, own['para.body.' + k]])))
  setLook(meta, own)
}

/** ריווח השורות והפסקאות של חיבור חדש @param {any} meta */
export function resetSpacing(meta) {
  const look = Object.fromEntries(
    Object.entries(setFields(STYLE_SETS[0])).filter(
      ([path]) => /^para\..*\.(lh|spaceBefore|spaceAfter)$/.test(path) && !path.startsWith('para.note.')
    )
  )
  setBodyLook(meta, Object.fromEntries(['lh', 'spaceBefore', 'spaceAfter'].map(k => [k, look['para.body.' + k]])))
  setLook(meta, look)
}

/** הערכה שהחיבור נראה כמוה עכשיו, או '' @param {any} meta @param {{ id: string, look: Record<string, any> }[]} [mine] */
export function currentSet(meta, mine = []) {
  const now = fieldsOf(meta),
    same = look => {
      const paths = new Set([...Object.keys(now), ...Object.keys(look)])
      return [...paths].every(p => (now[p] || null) === (look[p] || null))
    }
  return [...mine, ...STYLE_SETS.map(set => ({ id: set.id, look: setFields(set) }))].find(s => same(s.look))?.id || ''
}

/** ערכה אישית מההעדפות או מגיבוי: רק שדות מוכרים בערכים תקינים, כי הם נכנסים ל־CSS
 * @param {any} set @returns {{ id: string, name: string, look: Record<string, any> } | null} */
export function cleanSet(set) {
  if (typeof set?.id !== 'string' || !/^[\w-]{1,40}$/.test(set.id) || typeof set.name !== 'string') return null
  const look = Object.fromEntries(Object.entries(cleanLook(set.look)).filter(([path]) => inSet(path)))
  return Object.keys(look).length ? { id: set.id, name: set.name.trim().slice(0, 60) || 'ערכה', look } : null
}
