// @ts-check
// מקטעים שהשתנו, בשמירה של מסמך Word (sectionList.js)
import { elementText, withoutElement } from '../../io/docx/xmltext.js'
import { eachSection, headsOf, withHeads } from './sections.js'
import { LAST, fileSections, readValue, sectionsOf } from './sectionList.js'
import { writePageSize } from './pageSize.js'

const SECTION = 'w:sectPr'

/** סוף מקטע יושב במאפייני הפסקה האחרונה שלו: אחרי חלוקה או צירוף הוא עובר לאחרונה @param {string[]} xml @param {string} section */
export function sectionLast(xml, section) {
  const plain = xml.map(x => withoutElement(x, SECTION))
  plain.push(
    /** @type {string} */ (plain.pop())
      .replace(/^(<w:p\b[^>]*>)(?:\s*<w:pPr\/>|(?!\s*<w:pPr\b))/, '$1<w:pPr></w:pPr>')
      .replace(/<w:pPrChange\b|<\/w:pPr>/, m => section + m)
  )
  return plain
}

/** הבלוק עם סוף המקטע שנקבע לו במסמך @param {string} xml @param {any} node @param {any} meta */
export function ownSection(xml, node, meta) {
  const value = node.attrs.sect
  if (value == null) return xml
  if (!value) return withoutElement(xml, SECTION)
  // במסמך שהיה בו מקטע אחד המידות הן של כל המסמך
  const own = readValue(value).xml,
    section = meta.word.canResizePage ? writePageSize(own, meta) : own
  if (/^<w:p[\s>]/.test(xml) && xml.endsWith('</w:p>')) return sectionLast([xml], section)[0]
  return withoutElement(xml, SECTION) + `<w:p><w:pPr>${section}</w:pPr></w:p>`
}

/** הכותרות של כל מקטע בקובץ, כולל מה שהוא יורש מהמקטע שלפניו: המקור ← סוג ← תג
 * @param {any} pkg @param {string} docXml */
function inheritedHeads(pkg, docXml) {
  const ends = [...fileSections(pkg)].map(([origin, xml]) => ({ origin, heads: headsOf(xml) })),
    /** @type {Map<string, string>[]} */
    inFile = []
  eachSection(docXml, section => {
    inFile.push(headsOf(section))
    return section
  })
  // פסקאות שתמונה חילקה רשומות בסוף הרשימה, והמקום שלהן ידוע רק מהקובץ
  const key = (/** @type {Map<string, string>} */ heads) =>
      [...heads].map(([type, tag]) => type + /\br:id="([^"]*)"/.exec(tag)?.[1]).join(),
    /** @type {Map<string, Map<string, string>>} */
    found = new Map()
  let now = new Map()
  inFile.forEach((heads, i) => {
    now = new Map([...now, ...heads])
    if (i === inFile.length - 1) return found.set(LAST, now)
    const at = ends.findIndex(e => key(e.heads) === key(heads))
    if (at >= 0) found.set(ends.splice(at, 1)[0].origin, now)
  })
  return found
}

/** מקטע בלי כותרת משלו ממשיך ב־Word את זו של המקטע שלפניו. כשהמקטע שלפניו נמחק, הכותרת שהוא ירש נכתבת בו
 * @param {string} xml גוף המסמך, כולל המקטע האחרון @param {{ doc: any, pkg: any, meta: any, docXml: string }} o */
export function keepHeads(xml, { doc, pkg, meta, docXml }) {
  const list = sectionsOf(doc, pkg, meta),
    origins = [...fileSections(pkg).keys(), LAST]
  if (origins.length < 2 || origins.every((origin, i) => list[i]?.origin === origin)) return xml
  let count = 0
  eachSection(xml, section => {
    count++
    return section
  })
  if (count !== list.length) return xml
  const wanted = inheritedHeads(pkg, docXml)
  let now = new Map()
  return eachSection(xml, (section, i) => {
    const own = headsOf(section),
      missing = [...(wanted.get(list[i].origin) || [])].filter(
        ([type, tag]) => !own.has(type) && now.get(type) !== tag
      ),
      out = withHeads(
        section,
        missing.map(m => m[1])
      )
    now = new Map([...now, ...headsOf(out)])
    return out
  })
}

/** המקטע האחרון @param {string} section מה שבקובץ @param {any} meta */
export const lastOwn = (section, meta) => (meta.word.sect == null ? section : readValue(meta.word.sect).xml)

/** לפסקאות שנכתבו יחד ויש ביניהן סוף מקטע שהשתנה: לכל אחת שלה
 * @param {string[]} xml @param {any[]} nodes @param {any} pkg @param {any} meta */
export function groupSections(xml, nodes, pkg, meta) {
  return xml.map((x, i) => {
    const node = nodes[i]
    if (node.attrs.sect != null) return ownSection(x, node, meta)
    const plain = withoutElement(x, SECTION),
      own = elementText(pkg.orig?.[node.attrs.id]?.[1] || '', SECTION)
    return own ? sectionLast([plain], own)[0] : plain
  })
}
