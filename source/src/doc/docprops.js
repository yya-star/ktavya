// @ts-check
// מאפייני החיבור (כמו "מידע" ב־Word): מחבר, נושא, מילות מפתח, קטגוריה והערות – ב־meta.settings.props; השם הוא meta.title.
// anonymous – הפרטים האישיים הוסרו בבדיקה שלפני שליחה, ולכן גם בייצוא לא נכתב שם המשתמש. ספירות – docStats.
import { countDoc, total } from './textcount.js'

/** @type {Array<[string, string]>} */
export const PROP_FIELDS = [
  ['author', 'מחבר'],
  ['subject', 'נושא'],
  ['keywords', 'מילות מפתח'],
  ['category', 'קטגוריה'],
  ['comments', 'הערות']
]

/** רק השדות המוכרים, כטקסט קצר @param {any} raw @returns {Record<string, any>} */
export function cleanProps(raw) {
  /** @type {Record<string, any>} */
  const out = {}
  for (const [key] of PROP_FIELDS) {
    const text = typeof raw?.[key] === 'string' ? raw[key].trim().slice(0, 2000) : ''
    if (text) out[key] = text
  }
  if (raw?.anonymous) out.anonymous = true
  return out
}
/** @param {any} meta */
export const propsOf = meta => cleanProps(meta?.settings?.props)

/** @param {any} meta @param {any} props */
export function setProps(meta, props) {
  const clean = cleanProps(props)
  if (Object.keys(clean).length) meta.settings.props = clean
  else delete meta.settings.props
}

/** ספירות החיבור, עם הביאורים @param {import('prosemirror-model').Node} doc */
export function docStats(doc) {
  const objects = { tables: 0, images: 0 }
  doc.descendants(node => {
    if (node.type.name === 'table') objects.tables++
    else if (node.type.name === 'image') objects.images++
    return !node.isTextblock
  })
  const count = countDoc(doc)
  return { ...total(count), paras: count.body.paras, ...objects }
}

/** המאפיינים שנקראו מקובץ Word (io/docxcore.js) @param {any} meta @param {any} read */
export function takeProps(meta, read) {
  if (!read) return
  setProps(meta, { ...read, anonymous: meta.settings.props?.anonymous && !read.author })
  if (read.final) meta.settings.final = true
  else delete meta.settings.final
  if (!isNaN(Date.parse(read.created))) meta.created = new Date(read.created).toISOString()
}
