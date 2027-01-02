// @ts-check
// הכותרות העליונות והתחתונות של מסמך Word פתוח. כל כותרת היא קובץ משלה בתוך ה־docx, והיא נקראת ונכתבת כמו מסמך Word קטן:
// התוכן שלה מחליף את גוף המסמך, והשאר (סגנונות, תמונות) אותו דבר. כך גם כאן משתנה בקובץ רק מה שנערך.
// מה שנערך שמור ב־meta.word.heads (שם הקובץ ← xml), ונכתב בשמירה. המקור נשאר בחבילה.
// לקישור ולתמונה שנוספו יש גם קשר (meta.word.headRels) וקובץ (wordPkg.headFiles): כל כותרת מפנה דרך קובץ קשרים משלה.
import { strToU8, zipSync } from 'fflate'
import { emptyHeader, relsXml } from '../../io/export/docxdecor.js'
import { readDocx } from '../../io/docx/read.js'
import { zipParts } from '../../io/docx/parts.js'
import { newId } from '../../util.js'
import { fingerprint } from '../../io/pictures/origin.js'
import { fromBase64, relsOf, sameLinks, targetsOf } from './headLinks.js'
import { eachSection } from './sections.js'
import { wordMeta, wordPackage } from './view.js'
import { writeWordDocx } from './write.js'

const DOC = 'word/document.xml',
  DOC_RELS = 'word/_rels/document.xml.rels'
const NEW = { header: 'word/headerRoshem', footer: 'word/footerRoshem' }
/** הקובץ של כותרת שעוד אין במסמך @param {Part} part @param {PageType} type */
export const newHeadPath = (part, type) => `${NEW[part]}-${type}.xml`
const isOn = tag => !!tag && !/w:val="(?:0|false|off)"/.test(tag)
const decode = bytes => new TextDecoder().decode(bytes)

/** @typedef {'header' | 'footer'} Part */
/** @typedef {'default' | 'first' | 'even'} PageType */
/** path – הקובץ של הכותרת; חסר – אין עדיין כותרת כזו. section – המקטע הראשון שהיא שלו, מ־0
 * @typedef {{ part: Part, type: PageType, section: number, path: string, isNew: boolean }} Slot */

/** הקבצים שבחבילה @param {any} pkg */
export async function reader(pkg) {
  const read = zipParts(fromBase64(pkg.b64).buffer)
  // תמונות שנוספו לכותרות עוד לא בקובץ
  const added = pkg.headFiles || {}
  return {
    names: [...read.names(), ...Object.keys(added)],
    /** @param {string} name */
    text: async name => {
      const raw = await read(name, true)
      return raw ? decode(/** @type {Uint8Array} */ (raw)) : ''
    },
    /** @param {string} name */
    bytes: async name =>
      Object.hasOwn(added, name) ? fromBase64(added[name]) : /** @type {Uint8Array | null} */ (await read(name, true))
  }
}

/** הכותרות של המסמך, וגם אלה שעוד אפשר להוסיף. כותרת שמקטע מקבל מהמקטע שלפניו מופיעה פעם אחת
 * @param {{ meta: any, wordPkg: any }} tab @returns {Promise<{ slots: Slot[], sections: number, first: boolean }>} */
export async function headSlots({ meta, wordPkg }) {
  const io = await reader(wordPkg),
    targets = targetsOf(await io.text(DOC_RELS)),
    even = isOn(/<w:evenAndOddHeaders\b[^>]*>/.exec(await io.text('word/settings.xml'))?.[0]),
    /** @type {Slot[]} */
    slots = []
  let sections = 0,
    first = !!meta.word.firstHead
  eachSection(await io.text(DOC), (section, i) => {
    sections++
    const title = isOn(/<w:titlePg\b[^>]*>/.exec(section)?.[0])
    if (!i) first = meta.word.firstHead ?? title
    const types = /** @type {PageType[]} */ ([
      'default',
      ...((i ? title : first) ? ['first'] : []),
      ...(even ? ['even'] : [])
    ])
    for (const part of /** @type {Part[]} */ (['header', 'footer']))
      for (const type of types) {
        const tag = [...section.matchAll(new RegExp(`<w:${part}Reference\\b[^>]*>`, 'g'))]
            .map(m => m[0])
            .find(x => (/\bw:type="([^"]*)"/.exec(x)?.[1] || 'default') === type),
          path = tag && targets.get(/\br:id="([^"]*)"/.exec(tag)?.[1] || '')
        if (path && io.names.includes(path)) {
          if (!slots.some(s => s.path === path)) slots.push({ part, type, section: i, path, isNew: false })
        } else if (!i) slots.push({ part, type, section: 0, path: newHeadPath(part, type), isNew: true })
      }
    return section
  })
  // מסמך בלי מאפייני מקטע כלל
  if (!sections)
    for (const part of /** @type {Part[]} */ (['header', 'footer']))
      slots.push({ part, type: 'default', section: 0, path: newHeadPath(part, 'default'), isNew: true })
  return { slots, sections: Math.max(1, sections), first }
}

/** @param {Part} part */
export const blankHead = part => {
  const xml = emptyHeader().replace('<w:p/>', '<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr></w:p>')
  return part === 'header' ? xml : xml.replace('<w:hdr ', '<w:ftr ').replace('</w:hdr>', '</w:ftr>')
}
const ROOT = /<w:(hdr|ftr)\b([^>]*)>/

/** @param {import('prosemirror-model').Node} doc */
const hasText = doc => {
  let found = false
  doc.descendants(node => !(found ||= node.isTextblock))
  return found
}

/** @param {Element} el @param {string} name */
const inner = (el, name) => [...el.children].find(c => c.localName === name)

// Word עוטף מספר עמוד שנבחר מהגלריה בפקד תוכן סביב פסקאות הכותרת. העטיפה חוזרת בכתיבה, כדי ש־Word יכיר אותו כמספר עמוד
/** @param {string} xml הקובץ שנקרא @param {string} written הקובץ שנכתב, בלי העטיפה */
function rewrap(xml, written) {
  const old = new DOMParser().parseFromString(xml, 'application/xml').documentElement,
    [box] = old.children
  if (box?.localName !== 'sdt' || !inner(box, 'sdtContent')) return written
  const made = new DOMParser().parseFromString(written, 'application/xml'),
    shell = /** @type {Element} */ (made.importNode(box, true)),
    content = /** @type {Element} */ (inner(shell, 'sdtContent')),
    blocks = [...made.documentElement.children],
    inside = blocks.slice(0, Math.max(1, blocks.length - (old.children.length - 1)))
  content.replaceChildren(...inside)
  made.documentElement.prepend(shell)
  return new XMLSerializer().serializeToString(made)
}

/** פסקאות כמסמך Word קטן, עם הסגנונות והמספור של המסמך שהן שלו
 * @param {Awaited<ReturnType<typeof reader>>} io @param {string} names המאפיינים של האלמנט הראשי @param {string} body
 * @param {string} [rels] הקשרים של הפסקאות */
export async function readBody(io, names, body, rels = '') {
  /** @type {Record<string, Uint8Array>} */
  const files = {
      [DOC]: strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document${names}><w:body>${body}</w:body></w:document>`
      ),
      [DOC_RELS]: strToU8(rels || relsXml(''))
    },
    wanted = new Set(targetsOf(rels).values())
  for (const name of io.names)
    if (
      wanted.has(name) ||
      /^(\[Content_Types\]\.xml|_rels\/\.rels|word\/(styles|numbering|fontTable)\.xml|word\/theme\/[^/]+)$/.test(name)
    ) {
      const bytes = await io.bytes(name)
      if (bytes) files[name] = bytes
    }
  const bytes = zipSync(files, { level: 0 })
  return { bytes, names: new Set(Object.keys(files)), result: await readDocx(bytes.slice().buffer, { word: true }) }
}

/** הכותרת כמסמך שאפשר לערוך @param {{ meta: any, wordPkg: any }} tab @param {Slot} slot */
export async function openHead({ meta, wordPkg }, slot) {
  const io = await reader(wordPkg),
    xml = meta.word.heads?.[slot.path] || (await io.text(slot.path)) || blankHead(slot.part),
    [open, tag, names] = ROOT.exec(xml) || []
  if (!open) throw Error('מבנה הכותרת אינו מוכר.')
  const end = xml.lastIndexOf(`</w:${tag}>`)
  if (end < 0) throw Error('מבנה הכותרת אינו מוכר.')
  const rels = meta.word.headRels?.[slot.path] || (slot.isNew ? '' : await io.text(relsOf(slot.path))),
    { bytes, names: had, result } = await readBody(io, names, xml.slice(xml.indexOf(open) + open.length, end), rels),
    headMeta = wordMeta('', result)
  let doc = result.doc,
    spare = ''
  // כותרת שיש בה רק תמונה או ציור: פסקה ריקה, כדי שיהיה היכן לכתוב. בלי כתיבה היא לא נשמרת
  if (!hasText(doc)) {
    spare = newId()
    doc = doc.copy(doc.content.addToEnd(doc.type.schema.nodes.paragraph.create({ id: spare })))
  }
  return { xml, rels, spare, doc, meta: headMeta, pkg: wordPackage(bytes, result.word), names: had, root: open, tag }
}

/** @param {Awaited<ReturnType<typeof openHead>>} head @param {import('prosemirror-model').Node} doc
 * @returns {Promise<{ xml: string, rels: string, media: Record<string, Uint8Array> }>} הקובץ של הכותרת; rels ריק – בלי שינוי */
export async function writeHead({ xml: before, rels: links, meta, pkg, names, root, tag, spare }, doc) {
  const last = doc.lastChild
  if (spare && last?.attrs.id === spare && !last.content.size && doc.childCount > 1)
    doc = doc.copy(doc.content.cut(0, doc.content.size - last.nodeSize))
  const { bytes } = await writeWordDocx(doc, meta, pkg, { quick: true }),
    read = zipParts(bytes.slice().buffer),
    xml = decode(/** @type {Uint8Array} */ (await read(DOC, true))),
    from = /<w:body\b[^>]*>/.exec(xml),
    body = from ? xml.slice(from.index + from[0].length, xml.lastIndexOf('</w:body>')) : ''
  let rels = decode(/** @type {Uint8Array} */ (await read(DOC_RELS, true)))
  /** @type {Record<string, Uint8Array>} */
  const media = {}
  for (const name of read.names()) {
    if (!name.startsWith('word/media/') || name.endsWith('/') || names.has(name)) continue
    // השם לפי התוכן, כדי שתמונות של כותרות שונות ושל גוף המסמך לא ידרסו זו את זו
    const data = /** @type {Uint8Array} */ (await read(name, true)),
      made = `media/head-${fingerprint(data)}.${name.split('.').pop()}`
    media['word/' + made] = data
    rels = rels.replaceAll(`"${name.slice(5)}"`, `"${made}"`)
  }
  return {
    xml: rewrap(before, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${root}${body || '<w:p/>'}</w:${tag}>`),
    rels: sameLinks(rels, links) ? '' : rels,
    media
  }
}
