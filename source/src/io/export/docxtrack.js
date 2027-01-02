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
/** החלפת המקום בספירה, לכתיבה שנעצרת באמצע (pausable.js) @param {number} at @returns {number} מה שהיה */
export function swapChanges(at) {
  const was = last
  last = at
  return was
}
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

/** ריצה של אובייקט: טקסט שבתיבת טקסט אינו משתנה כשהתיבה נמחקת @param {any} node @param {string} xml */
export const trackObjectRun = (node, xml) =>
  [...KINDS].reverse().reduce((inner, kind) => {
    const stamp = changeOf(node, kind)
    return stamp ? `<w:${kind} ${attrs(stamp)}>${inner}</w:${kind}>` : inner
  }, xml)

/** השינוי של מעבר שורה בהערה שכל שורה שלה היא פסקה, על סוף הפסקה (docxnotelist.js) @param {any} node */
export const lineSigns = node =>
  KINDS.map(kind => (changeOf(node, kind) ? `<w:${kind} ${attrs(changeOf(node, kind))}/>` : '')).join('')
/** המספר האוטומטי שנכתב בתחילת כותרת: נוסף או נמחק איתה, כשכולה נוספה או נמחקה @param {any} node @param {string} runs */
export function trackNumber(node, runs) {
  const stamp = kind => (node.children.every(child => changeOf(child, kind)) ? blockChange(node, kind) : null)
  return around('ins', stamp('ins'), around('del', stamp('del'), runs))
}

const signs = node =>
  KINDS.map(kind => (blockChange(node, kind) ? `<w:${kind} ${attrs(blockChange(node, kind))}/>` : '')).join('')

/** מאפייני הריצה של סוף הפסקה @param {any} node @param {string} rPr */
export const trackEnd = (node, rPr) => (node.attrs?.tc ? rPr.replace('<w:rPr>', '<w:rPr>' + signs(node)) : rPr)

/** בתוך w:trPr: שורה שנוספה או נמחקה, או שכל הטבלה כזו @param {any} row @param {any} table */
export const trackRow = (row, table) => signs(row.attrs.tc ? row : table)

/** ריצות של בלוק שלם: אובייקט, או תמונה עטופה שנכתבת בתוך הפסקה שאחריה @param {any} node @param {string} runs */
export const trackBlockRuns = (node, runs) =>
  around('ins', blockChange(node, 'ins'), around('del', blockChange(node, 'del'), runs))

/** הפסקה של תמונה, מפריד או מעבר, וגם פסקת הכיתוב של התמונה @param {any} node @param {string} xml */
export function trackObject(node, xml) {
  if (!node.attrs.tc) return xml
  return xml.replace(/<w:p>(?:<w:pPr>(.*?)<\/w:pPr>)?(.*?)<\/w:p>/gs, (_, props = '', content) => {
    const runs = content.replace(RUNS, part => trackBlockRuns(node, part))
    return `<w:p><w:pPr>${props}<w:rPr>${signs(node)}</w:rPr></w:pPr>${runs}</w:p>`
  })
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
