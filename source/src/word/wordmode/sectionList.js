// @ts-check
// המקטעים של מסמך Word פתוח. בקובץ המאפיינים של מקטע (w:sectPr) יושבים בפסקה האחרונה שלו, ושל המקטע האחרון – בסוף המסמך.
// מקטע שלא נגעו בו נקרא מה־XML השמור של הפסקה. מה שהשתנה כתוב במסמך עצמו, ולכן ביטול וביצוע חוזר פועלים עליו:
//   attrs.sect של הפסקה – '' (אין כאן סוף מקטע) או "<מקור>|<w:sectPr>" · meta.word.sect – המקטע האחרון, באותה צורה
// המקור הוא הפסקה שבה עמד המקטע בקובץ, או LAST. לפיו יודעים בשמירה אילו כותרות הוא ירש (sectionPatch.js).
import { elementText } from '../../io/docx/xmltext.js'
import { lastSection } from './sections.js'
import { zipParts } from '../../io/docx/parts.js'

/** @typedef {import('prosemirror-model').Node} PMNode */
/** node – הפסקה שבסוף המקטע; null במקטע האחרון. from, to – מה שבתוך המקטע
 * @typedef {{ node: PMNode | null, pos: number, from: number, to: number, origin: string, xml: string }} WordSection */

export const LAST = '*'
const SECTION = 'w:sectPr'

/** מסומן בעסקה שקובעת את המקטעים בעצמה */
export const SECTION_EDIT = 'wordSections'

/** @param {{ origin: string, xml: string }} section */
export const sectionValue = ({ origin, xml }) => origin + '|' + xml
/** @param {string} value */
export function readValue(value) {
  const at = value.indexOf('|')
  return { origin: value.slice(0, at), xml: value.slice(at + 1) }
}

/** @type {WeakMap<object, Map<string, string>>} */
const files = new WeakMap()
/** המקטעים שבקובץ: הפסקה ← המאפיינים. פסקה שתמונה חילקה לכמה בלוקים – הבלוק האחרון שלה @param {any} pkg */
export function fileSections(pkg) {
  const known = files.get(pkg)
  if (known) return known
  /** @type {Map<string, string>} */
  const ends = new Map()
  /** @param {string} id @param {string} xml */
  const add = (id, xml) => {
    const section = xml.includes('<' + SECTION) && elementText(xml, SECTION)
    if (section) ends.set(id, section)
  }
  for (const [id, rec] of Object.entries(pkg.orig || {})) add(id, rec?.[1] || '')
  for (const part of Object.values(pkg.parted || {})) add(part.ids.at(-1), part.xml)
  files.set(pkg, ends)
  return ends
}

/** טיוטה ישנה, שהמקטע האחרון לא נשמר בה לבדו: נקרא מהקובץ המקורי שבתוכה @param {any} pkg */
export async function loadLast(pkg) {
  if (pkg.sect != null) return
  const bytes = Uint8Array.from(atob(pkg.b64), c => c.charCodeAt(0)),
    xml = new TextDecoder().decode(/** @type {Uint8Array} */ (await zipParts(bytes.buffer)('word/document.xml', true))),
    at = lastSection(xml)
  pkg.sect = at < 0 ? '' : elementText(xml.slice(at, xml.indexOf('</w:body>', at)), SECTION)
}

/** סוף המקטע שבפסקה הזו, או null @param {PMNode} node @param {any} pkg */
export function sectionIn(node, pkg) {
  const own = node.attrs.sect
  if (own != null) return own ? readValue(own) : null
  const xml = fileSections(pkg).get(node.attrs.id)
  return xml ? { origin: node.attrs.id, xml } : null
}

/** @type {WeakMap<PMNode, { pkg: any, last: string | undefined, list: WordSection[] }>} */
const lists = new WeakMap()
/** כל המקטעים לפי הסדר; האחרון תמיד קיים, גם כשאין לו מאפיינים בקובץ
 * @param {PMNode} doc @param {any} pkg @param {any} [meta] @returns {WordSection[]} */
export function sectionsOf(doc, pkg, meta) {
  const last = meta?.word?.sect,
    known = lists.get(doc)
  if (known && known.pkg === pkg && known.last === last) return known.list
  /** @type {WordSection[]} */
  const list = []
  let from = 0
  doc.forEach((node, pos) => {
    const end = sectionIn(node, pkg)
    if (!end) return
    const to = pos + node.nodeSize
    list.push({ node, pos, from, to, ...end })
    from = to
  })
  const own = last == null ? { origin: LAST, xml: pkg.sect || '' } : readValue(last)
  list.push({ node: null, pos: doc.content.size, from, to: doc.content.size, ...own })
  if (pkg.sect != null) lists.set(doc, { pkg, last, list })
  return list
}

/** המקטע שבו המקום @param {WordSection[]} list @param {number} pos */
export const sectionAtPos = (list, pos) =>
  Math.max(
    0,
    list.findIndex((s, i) => pos < s.to || i === list.length - 1)
  )
