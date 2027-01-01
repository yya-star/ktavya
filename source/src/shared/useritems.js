// © רושם
// @ts-check
// הפריטים של המשתמש: חיפוש שמור, רשימת החלפה ועיטור, קובץ JSON לכל פריט, משותפים לשלוש התוכנות (docs/shared-libs.md).
// כאן רק קריאת הקובץ, בדיקתו ושינוי שלו בלי לאבד שדות שלא מכירים. איפה הקבצים יושבים – של כל תוכנה.

export const ITEM_FORMAT = 'roshem-item'
export const ITEM_VERSION = 1

/** האפשרויות שנשמרות: אלה של findtext.js. אפשרות שלא כתובה אינה מסומנת */
export const ITEM_OPTIONS = [
  'nikud',
  'punct',
  'space',
  'controls',
  'cs',
  'finals',
  'word',
  'prefix',
  'suffix',
  'wild',
  'forms',
  'sounds'
]

/** @typedef {{ find: string, replace?: string, options?: Record<string, boolean>, off?: boolean }} Pair */
/** @typedef {{ format: string, v: number, kind: string, id: string, name: string, updated?: string, data: any }} Item */

const isObject = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x)
const isPair = (/** @type {any} */ p) =>
  isObject(p) &&
  typeof p.find === 'string' &&
  (p.replace === undefined || typeof p.replace === 'string') &&
  (p.options === undefined || isObject(p.options))

/** @type {Record<string, (data: any) => boolean>} */
const KINDS = {
  search: d => isPair(d) && !!d.find,
  replacements: d => isObject(d) && Array.isArray(d.pairs) && d.pairs.every(isPair),
  // הציור עצמו נבדק בתוכנה שמציירת אותו
  ornament: d => isObject(d) && Array.isArray(d.box) && Array.isArray(d.paths) && d.paths.length > 0
}

/**
 * ok – פועל. newer – מגרסה חדשה יותר: מוצג בשמו, לא פועל ולא נערך. skip – לא מוצג. הקובץ עצמו נשאר תמיד
 * @param {string} text @returns {{ state: 'ok' | 'newer', item: Item } | { state: 'skip' }}
 */
export function readItem(text) {
  let item
  try {
    item = JSON.parse(text.replace(/^\ufeff/, ''))
  } catch {
    return { state: 'skip' }
  }
  const known =
    isObject(item) &&
    item.format === ITEM_FORMAT &&
    Object.hasOwn(KINDS, item.kind) &&
    Number.isSafeInteger(item.v) &&
    item.v >= 1 &&
    /^[\w-]{1,40}$/.test(item.id) &&
    typeof item.name === 'string' &&
    !!item.name.trim()
  if (!known) return { state: 'skip' }
  if (item.v > ITEM_VERSION) return { state: 'newer', item }
  return KINDS[item.kind](item.data) ? { state: 'ok', item } : { state: 'skip' }
}

/** @param {string} kind @param {string} id @param {string} name @param {any} data @returns {Item} */
export const newItem = (kind, id, name, data) => ({
  format: ITEM_FORMAT,
  v: ITEM_VERSION,
  kind,
  id,
  name,
  updated: new Date().toISOString(),
  data
})

/** שינוי של פריט קיים: שדה שלא מכירים נשאר, ושדה שניתן כ־undefined יורד
 * @param {Item} item @param {{ name?: string, data?: any }} change @returns {Item} */
export function changeItem(item, { name = item.name, data = {} }) {
  const merged = { ...item.data, ...data }
  for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k]
  return { ...item, name, updated: new Date().toISOString(), data: merged }
}

/** @param {Item} item */
export const writeItem = item => JSON.stringify(item, null, 1) + '\n'

/** רק מה שמסומן @param {Record<string, any>} o @returns {Record<string, boolean> | undefined} */
export function itemOptions(o) {
  const on = ITEM_OPTIONS.filter(k => o[k] === true)
  return on.length ? Object.fromEntries(on.map(k => [k, true])) : undefined
}

/** כל האפשרויות, גם אלה שלא מסומנות @param {Record<string, any>} [options] @returns {Record<string, boolean>} */
export const allOptions = options => Object.fromEntries(ITEM_OPTIONS.map(k => [k, options?.[k] === true]))
