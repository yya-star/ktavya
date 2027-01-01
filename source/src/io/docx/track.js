// @ts-check
// שינויים במעקב מקובץ Word (w:ins, w:del, w:moveTo, w:moveFrom) – לסימנים של רושם (editor/track)
import { schema } from '../../doc/schema.js'
import { attr, child, word } from './parts.js'

/** @typedef {import('../../editor/track/marks.js').Stamp} Stamp */
const NO_NAME = 'מגיה'

/** @param {Element} node @returns {Stamp} */
export function stampOf(node) {
  const author = (attr(node, 'author') || '').trim().slice(0, 80),
    date = attr(node, 'date') || ''
  return { author: author === NO_NAME ? '' : author, date: Number.isNaN(Date.parse(date)) ? '' : date }
}

/** @param {Element} node @returns {'ins' | 'del' | null} */
export const changeKind = node =>
  word(node, 'ins') || word(node, 'moveTo') ? 'ins' : word(node, 'del') || word(node, 'moveFrom') ? 'del' : null

/** התוכן של w:ins או w:del @param {Element} node @param {any[]} items תוצאת הקריאה: צמתים, ומעברים שמפצלים את הפסקה */
export function markChange(node, items) {
  const kind = /** @type {'ins' | 'del'} */ (changeKind(node)),
    stamp = stampOf(node),
    mark = schema.marks[kind].create(stamp)
  return items.flatMap(item => {
    if (!item.split) return [item.isInline ? item.mark(mark.addToSet(item.marks)) : withChange(item, { [kind]: stamp })]
    // מעבר עמוד או טור בתוך השינוי: רק מה שנוסף נשאר
    if (!item.node) return kind === 'del' ? [] : [item]
    return [{ ...item, node: withChange(item.node, { [kind]: stamp }) }]
  })
}
const withChange = (node, tc) =>
  'tc' in node.attrs
    ? node.type.create({ ...node.attrs, tc: { ...node.attrs.tc, ...tc } }, node.content, node.marks)
    : node

/** השינוי שרשום ב־w:rPr של סוף הפסקה או ב־w:trPr של השורה @param {Element | undefined} props */
export function readChange(props) {
  /** @type {import('../../editor/track/marks.js').BlockChange} */
  const tc = {}
  for (const node of props?.children || []) {
    const kind = changeKind(node)
    if (kind) tc[kind] = stampOf(node)
  }
  return tc.ins || tc.del ? tc : null
}
/** @param {Element} paragraph */
export const paragraphChange = paragraph => readChange(child(child(paragraph, 'pPr'), 'rPr'))

/** הסימנים של מעבר השורה שאחרי פסקה בהערה: ברושם ההערה היא שורות, והשינוי של סוף הפסקה רשום על המעבר
 * @param {Element} paragraph */
export const lineMarks = paragraph =>
  Object.entries(paragraphChange(paragraph) || {}).map(([kind, stamp]) => schema.marks[kind].create(stamp))

/** השינוי של שורות שנשמרות כאובייקט אחד, כשהוא של כולן @param {Element[]} rows */
export function rowsChange(rows) {
  const [first, ...rest] = rows.map(row => readChange(child(row, 'trPr')))
  return first && rest.every(tc => JSON.stringify(tc) === JSON.stringify(first)) ? first : null
}

/** טבלה שכל השורות שלה נוספו או נמחקו היא שינוי אחד @param {any} table */
export function wholeTableChange(table) {
  const [first, ...rest] = table.children.map(row => row.attrs.tc)
  const same = first && rest.every(tc => tc && !tc.ins === !first.ins && !tc.del === !first.del)
  if (!same) return table
  const rows = table.children.map(row => row.type.create({ ...row.attrs, tc: null }, row.content))
  return table.type.create({ ...table.attrs, tc: first }, rows)
}
