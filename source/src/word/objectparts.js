// @ts-check
// אובייקט של Word (צורה, תרשים, תיבת טקסט, אובייקט של תוכנה אחרת) מפנה לחלקים אחרים בקובץ: תמונות, נתוני תרשים, קובץ
// מוטבע. כאן הם נאספים מהקובץ שלו, כדי שאפשר יהיה לכתוב את האובייקט בקובץ אחר, או פעם נוספת באותו קובץ

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const DIAGRAM_DRAWING = /(<dsp:dataModelExt\b[^>]*?\brelId=")([^"]+)(")/
const MAIN = /^word\/(document|styles|numbering|settings|footnotes|endnotes|comments)\.xml$/

/** @typedef {{ id: string, type: string, target: string, part?: string }} Rel part – החלק שבקובץ, ובלעדיו target הוא כתובת חיצונית */
/** @typedef {{ bytes: Uint8Array, type: string, rels: Rel[] }} Part */
/** @typedef {(name: string) => Uint8Array | undefined} ReadPart */

const decode = (/** @type {Uint8Array | undefined} */ bytes) => (bytes ? new TextDecoder().decode(bytes) : '')
const parse = (/** @type {string} */ xml) => new DOMParser().parseFromString(xml, 'application/xml')

/** ה־XML של אובייקט, בתוך האלמנט הראשי של המסמך (ממנו באות הקידומות). null – לא תקין
 * @param {string} raw @param {string} documentElement */
export function parseObject(raw, documentElement) {
  const root = parse(documentElement + raw + '</w:document>').documentElement
  return root.getElementsByTagName('parsererror').length ? null : root
}

/** ההפניות לחלקים אחרים: r:id, ‏r:embed וכדומה @param {Element} root @returns {Attr[]} */
export const references = root =>
  [...root.getElementsByTagName('*')].flatMap(el =>
    [...el.attributes].filter(
      a => a.value && (a.namespaceURI === REL || (a.localName === 'relid' && a.prefix && a.prefix !== 'xmlns'))
    )
  )

const folder = (/** @type {string} */ name) => name.slice(0, name.lastIndexOf('/') + 1)
const relsName = (/** @type {string} */ name) => folder(name) + '_rels/' + name.slice(folder(name).length) + '.rels'

/** @param {string} target @param {string} owner */
function resolve(target, owner) {
  if (target.startsWith('/')) return target.slice(1)
  /** @type {string[]} */
  const path = folder(owner).split('/').filter(Boolean)
  for (const step of target.split('/'))
    if (step === '..') path.pop()
    else if (step !== '.') path.push(step)
  return path.join('/')
}

/** @param {ReadPart} read @param {string} owner @returns {Rel[]} */
export function relsOf(read, owner) {
  const bytes = read(relsName(owner))
  if (!bytes) return []
  return [...parse(decode(bytes)).getElementsByTagNameNS('*', 'Relationship')].map(rel => {
    const target = rel.getAttribute('Target') || ''
    return {
      id: rel.getAttribute('Id') || '',
      type: rel.getAttribute('Type') || '',
      target,
      ...(rel.getAttribute('TargetMode') === 'External' ? {} : { part: resolve(target, owner) })
    }
  })
}

/** @param {ReadPart} read @returns {(name: string) => string} */
function contentTypes(read) {
  const types = parse(decode(read('[Content_Types].xml'))),
    find = (/** @type {string} */ tag, /** @type {string} */ attr, /** @type {string} */ value) =>
      [...types.getElementsByTagNameNS('*', tag)]
        .find(x => x.getAttribute(attr)?.toLowerCase() === value.toLowerCase())
        ?.getAttribute('ContentType')
  return name =>
    find('Override', 'PartName', '/' + name) || find('Default', 'Extension', name.split('.').pop() || '') || ''
}

/**
 * החלקים שהקשרים האלה מובילים אליהם, עם מה שהם עצמם מפנים אליו
 * @param {ReadPart} read @param {string[]} ids מזהי הקשרים שבמסמך
 * @returns {{ rels: Rel[], parts: Record<string, Part> } | null} null – חסר חלק, ואי אפשר לכתוב את האובייקט במקום אחר
 */
export function collectParts(read, ids) {
  const all = relsOf(read, 'word/document.xml'),
    typeOf = contentTypes(read),
    /** @type {Record<string, Part>} */
    parts = {},
    /** @type {Rel[]} */
    rels = []
  /** @param {string} name @returns {boolean} */
  function take(name) {
    if (parts[name]) return true
    const bytes = read(name),
      type = typeOf(name)
    if (!bytes || !type || MAIN.test(name)) return false
    parts[name] = { bytes, type, rels: relsOf(read, name) }
    return parts[name].rels.every(rel => !rel.part || take(rel.part))
  }
  const queue = [...new Set(ids)]
  for (const id of queue) {
    const rel = all.find(x => x.id === id)
    if (!rel || (rel.part && !take(rel.part))) return null
    rels.push(rel)
    // נתוני SmartArt מפנים לציור שלהם דרך הקשרים של המסמך
    if (rel.part && rel.type.endsWith('/diagramData')) {
      const drawing = DIAGRAM_DRAWING.exec(decode(parts[rel.part].bytes))?.[2]
      if (drawing && !queue.includes(drawing) && all.some(x => x.id === drawing)) queue.push(drawing)
    }
  }
  return { rels, parts }
}

/** הפניה של נתוני SmartArt לציור, לפי המזהים החדשים @param {string} xml @param {Map<string, string>} ids */
export const moveDrawing = (xml, ids) =>
  xml.replace(DIAGRAM_DRAWING, (_, before, id, after) => before + (ids.get(id) || id) + after)
