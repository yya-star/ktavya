// @ts-check
// פעולות על סגנונות פסקה שלמים: מחיקה, שינוי שם, שכפול והעתקה בין חיבורים. הסגנון נכתב להגדרות החיבור, והפסקאות
// לשינוי שהפונקציה מקבלת – כך שביטול אחד מחזיר את שניהם (commands/metaedit.js).
// מפתח של סגנון: 'h1'…'h4' לכותרת, או מזהה הסגנון ב־meta.styles.para
import { newId } from '../util.js'
import { HEADING_LH } from './docstyles.js'
import { cleanStyleRecord } from './stylesafe.js'
import { fromWordStyle, toWordStyle } from './styletake.js'

/** סגנונות שיש בכל חיבור: אי אפשר למחוק אותם, כי קובץ בלעדיהם מושלם בפתיחה */
const BUILT_IN = new Set(['body', 'dibur', 'seif', 'source', 'summary', 'note'])
export const isHeadingKey = key => /^h[1-4]$/.test(key)
/** @param {any} meta @param {string} key */
export const styleAt = (meta, key) =>
  isHeadingKey(key) ? meta.styles.heading[key[1]] : Object.hasOwn(meta.styles.para, key) && meta.styles.para[key]

/** סגנון שהמשתמש יצר. במסמך Word – רק מה שנוצר ברושם, ולא סגנונות הקובץ @param {any} meta @param {string} key */
export function isOwnStyle(meta, key) {
  const st = !isHeadingKey(key) && styleAt(meta, key)
  if (!st || BUILT_IN.has(key) || key === meta.settings.defaultStyle) return false
  return meta.word ? !!st.wordNew : true
}
/** @param {any} meta @param {string} key */
export const canRename = (meta, key) => !isHeadingKey(key) && (!meta.word || isOwnStyle(meta, key))

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** @param {any} meta @param {string} name @param {string} [except] */
export const styleNamed = (meta, name, except) =>
  Object.keys(meta.styles.para).find(id => id !== except && sameName(meta.styles.para[id].name || id, name)) || null
/** שם פנוי: השם עצמו, או עם מספר @param {any} meta @param {string} name */
export function freeStyleName(meta, name) {
  let out = name
  for (let n = 2; styleNamed(meta, out); n++) out = `${name} (${n})`
  return out
}

/** מוסיף סגנון ומחזיר את המזהה שלו @param {any} meta @param {any} st */
export function addParaStyle(meta, st) {
  let id
  do id = 'u' + newId().slice(-6)
  while (Object.hasOwn(meta.styles.para, id))
  const own = { ...structuredClone(st), next: id }
  delete own.wordDirty
  delete own.key // קיצור מקשים שייך לסגנון אחד
  meta.styles.para[id] = meta.word ? toWordStyle(own, 'Ktavya' + id) : own
  return id
}

/** מחיקה: הפסקאות חוזרות לסגנון הרגיל, ועיצוב ישיר שלהן נשאר
 * @param {any} meta @param {string} id @param {import('prosemirror-state').Transaction} tr */
export function removeParaStyle(meta, id, tr) {
  delete meta.styles.para[id]
  for (const st of Object.values(meta.styles.para))
    if (st.next === id)
      st.next = Object.hasOwn(meta.styles.para, meta.settings.defaultStyle) ? meta.settings.defaultStyle : 'body'
  tr.doc.descendants((node, pos) => {
    if (node.attrs.style === id) tr.setNodeMarkup(pos, null, { ...node.attrs, style: null })
    return !node.isTextblock
  })
}

/** מראה של כותרת כסגנון פסקה: מה שמובן מאליו בכותרת נכתב, ומה שיש רק בה יורד @param {any} st */
function headingAsPara({ deco, num, numReset, numBefore, numForm, numAfter, startOn, keepLines, dropTop, ...st }) {
  return { ...st, lh: st.lh || HEADING_LH, align: st.align || 'center', bold: st.bold !== false }
}
/** עותק של סגנון פסקה או כותרת, כסגנון פסקה @param {any} meta @param {string} key @param {string} name */
export const duplicateStyle = (meta, key, name) => {
  const st = styleAt(meta, key)
  return addParaStyle(meta, { ...(isHeadingKey(key) ? headingAsPara(st) : st), name })
}

/** העתקת סגנון מחיבור אחר. replace – המזהה של הסגנון שיוחלף; בלי זה נוסף סגנון חדש
 * @param {any} meta @param {any} from הגדרות החיבור שממנו מעתיקים @param {string} key @param {string} name @param {string | null} [replace] */
export function adoptStyle(meta, from, key, name, replace = null) {
  const source = styleAt(from, key),
    plain = cleanStyleRecord(source.word ? fromWordStyle(structuredClone(source)) : source, meta.styles.para.body)
  if (isHeadingKey(key) && replace === key) {
    meta.styles.heading[key[1]] = plain
    return key
  }
  if (!replace) return addParaStyle(meta, { ...(isHeadingKey(key) ? headingAsPara(plain) : plain), name })
  const old = meta.styles.para[replace]
  if (old.word)
    meta.styles.para[replace] = {
      ...toWordStyle(plain, old.word),
      wordNew: old.wordNew,
      wordDirty: true,
      wordFrame: { border: true, shade: true }, // גם מה שהיה בסגנון הקודם ואין בחדש
      basedOn: old.basedOn,
      name: old.name,
      next: old.next
    }
  else meta.styles.para[replace] = { ...plain, name: old.name, next: old.next || replace }
  return replace
}
