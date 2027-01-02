// @ts-check
// נוסחה במסמך Word פתוח (m:oMath, ובשורה משלה m:oMathPara) היא אובייקט אחד: כשהייתה טקסט, אות שנוספה בתוכה או עיצוב של
// חלק ממנה החליפו בקובץ את כל המבנה שלה, השברים והשורשים, בטקסט רגיל
import { schema } from '../../doc/schema.js'
import { newId } from '../../util.js'

// שני מרחבי השמות: הרגיל, ושל קובץ שנשמר במבנה המחמיר (Strict)
const MATH = /\/math$/
// מה שהעורך מציג בעצמו גם בתוך נוסחה, ולא יהיה מוצג אם היא אובייקט אחד
export const SHOWN = [
  'footnoteReference',
  'endnoteReference',
  'commentRangeStart',
  'commentRangeEnd',
  'drawing',
  'pict'
]

/** @param {Element} node */
export const isFormula = node => /^oMath(?:Para)?$/.test(node.localName) && MATH.test(node.namespaceURI || '')

/** @param {Element} node @param {{ objects: Record<string, string> }} W @param {(node: Element) => string} xmlOf */
export function formulaInline(node, W, xmlOf) {
  if (SHOWN.some(name => node.getElementsByTagNameNS('*', name).length)) return null
  const key = newId('obj'),
    text = [...node.getElementsByTagNameNS(node.namespaceURI, 't')].map(t => t.textContent).join('')
  W.objects[key] = xmlOf(node)
  return schema.nodes.word_object.create({ key, label: text || 'נוסחה', math: true })
}
