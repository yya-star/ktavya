// @ts-check
// שינויים במעקב בקובץ Word: w:ins ו־w:del סביב הריצות, על סוף הפסקה (w:pPr/w:rPr) ועל שורות טבלה (w:trPr).
import { Fragment } from 'prosemirror-model'
import { KINDS, blockChange, changeOf } from '../../editor/track/marks.js'
import { X } from './xmlesc.js'

const NO_NAME = 'מגיה' // כמו בהערות המגיה (docxcomments.js)
const RUNS = /(?:<w:r[ >][\s\S]*?<\/w:r>)+/g
// טקסט ושדות שנמחקו נכתבים באלמנטים משלהם
const erased = xml =>
  xml
    .replace(/<w:t(?=[ >])/g, '<w:delText')
    .replace(/<\/w:t>/g, '</w:delText>')
    .replace(/<(\/?)w:instrText/g, '<$1w:delInstrText')

let last = 0
/** תחילת קובץ חדש: אותו חיבור נכתב תמיד עם אותם מזהים */
export const startChanges = () => (last = 0)
const attrs = ({ author, date }) =>
  `w:id="${++last + 700000}" w:author="${X(author || NO_NAME)}"` + (date ? ` w:date="${X(date)}"` : '')

/** @param {'ins' | 'del'} kind @param {any} stamp @param {string} xml */
const around = (kind, stamp, xml) =>
  stamp ? `<w:${kind} ${attrs(stamp)}>${kind === 'del' ? erased(xml) : xml}</w:${kind}>` : xml

/** הריצות של צומת בתוך השורה. טקסט שנוסף ונמחק: המחיקה בתוך ההוספה @param {any} node @param {string} xml */
export function trackRuns(node, xml) {
  if (!KINDS.some(kind => changeOf(node, kind))) return xml
  return xml.replace(RUNS, runs => around('ins', changeOf(node, 'ins'), around('del', changeOf(node, 'del'), runs)))
}

const signs = node =>
  KINDS.map(kind => (blockChange(node, kind) ? `<w:${kind} ${attrs(blockChange(node, kind))}/>` : '')).join('')

/** מאפייני הריצה של סוף הפסקה @param {any} node @param {string} rPr */
export const trackEnd = (node, rPr) => (node.attrs?.tc ? rPr.replace('<w:rPr>', '<w:rPr>' + signs(node)) : rPr)

/** בתוך w:trPr: שורה שנוספה או נמחקה, או שכל הטבלה כזו @param {any} row @param {any} table */
export const trackRow = (row, table) => signs(row.attrs.tc ? row : table)

/** פסקה של אובייקט אחד: תמונה, מפריד או מעבר @param {any} node @param {string} xml */
export function trackObject(node, xml) {
  if (!node.attrs.tc) return xml
  const [, open, props = '', runs] = /^(<w:p>)(<w:pPr>.*?<\/w:pPr>)?(<w:r>.*<\/w:r>)<\/w:p>$/s.exec(xml) || []
  if (!runs) return xml
  const inner = props.slice('<w:pPr>'.length, -'</w:pPr>'.length)
  const inside = around('ins', blockChange(node, 'ins'), around('del', blockChange(node, 'del'), runs))
  return `${open}<w:pPr>${inner}<w:rPr>${signs(node)}</w:rPr></w:pPr>${inside}</w:p>`
}

const UNMARKED = new Set(['toc', 'index_block', 'bib_block', 'section_break'])
/** תוכן עניינים, מפתח ומקטע אינם נושאים שינוי ב־Word: מה שנמחק יורד, ומה שנוסף נשאר @param {any} doc */
export function trackedForWord(doc) {
  if (!doc.children.some(node => UNMARKED.has(node.type.name) && node.attrs.tc)) return doc
  const settled = node => (node.attrs.tc.del ? [] : [node.type.create({ ...node.attrs, tc: null })])
  return doc.copy(
    Fragment.from(
      doc.children.flatMap(node => (UNMARKED.has(node.type.name) && node.attrs.tc ? settled(node) : [node]))
    )
  )
}
