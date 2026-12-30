// @ts-check
// הטקסט הנראה של פסקה או כותרת, לשימוש מחוץ למקום שלה (תוכן עניינים, רשימת איורים, הפניה, ייצוא לטקסט):
// בלי הביאורים שבתוכה ובלי סימוני המפתח, ועם מה שהתוכנה ממלאת – הפניות, מספרי כיתובים וציטוטים.
import { isField } from './fieldids.js'
import { markText } from './flatlist.js'

/** הטקסט של רכיב בשורה שהתוכנה ממלאת. null – רכיב אחר @param {any} n @returns {string | null} */
export function fieldText(n) {
  const type = n.type.name
  if (type === 'xref' && isField(n.attrs.to)) return '' // מספר העמוד ידוע רק על הדף
  if (type === 'xref') return pageWords(n.attrs, '') || n.attrs.cache || ''
  if (type === 'cite') return n.attrs.cache || ''
  if (type === 'seq') return n.attrs.n || ''
  if (type === 'list_mark') return markText(n.attrs.li)
  return null
}

/** הפניה לעמוד: המילה שלפני המספר והמילה שאחריו. num ריק – המספר עוד לא ידוע
 * @param {Record<string, any>} a מאפייני xref @param {string} num */
export function pageWords(a, num) {
  if (a.show !== 'page') return ''
  return (a.word ? 'עמוד ' : '') + (num || '?') + (a.cache ? ' ' + a.cache : '')
}

/** @param {any} node @param {number} [to] עד איזה מקום בתוך הפסקה @returns {string} */
export function plainText(node, to = Infinity) {
  let s = ''
  node.forEach((c, off) => {
    if (off >= to || c.marks.some(m => m.type.name === 'del')) return // נמחק במעקב
    if (c.isText) s += c.text
    else if (c.type.name === 'hard_break') s += ' '
    else s += fieldText(c) ?? ''
  })
  return s.replace(/\s+/g, ' ').trim()
}
