// @ts-check
// מאפייני הקובץ ב־Word: docProps/core.xml (שם, מחבר, נושא, מילות מפתח, קטגוריה, הערות, תאריכים), והסימון "סופי" שב־
// docProps/custom.xml (‎_MarkAsFinal). קריאה, כתיבה לקובץ חדש, ותיקון של החלקים הקיימים במסמך Word.
import { authorName } from '../doc/author.js'
import { propsOf } from '../doc/docprops.js'
import { X } from './export/xmlesc.js'

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const APP = 'רושם'
// השדה של רושם → האלמנט ב־core.xml
const TAGS = {
  title: 'dc:title',
  subject: 'dc:subject',
  author: 'dc:creator',
  keywords: 'cp:keywords',
  comments: 'dc:description',
  category: 'cp:category'
}
const stamp = value => {
  const time = new Date(value || Date.now())
  return (isNaN(+time) ? new Date() : time).toISOString().replace(/\.\d+Z$/, 'Z')
}

/** @param {any} meta */
export function coreXml(meta) {
  const props = propsOf(meta),
    user = props.anonymous ? '' : authorName()
  const fields = { ...props, title: meta.title, author: props.author || user || APP }
  const date = (tag, value) => `<dcterms:${tag} xsi:type="dcterms:W3CDTF">${stamp(value)}</dcterms:${tag}>`
  return (
    `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"` +
    ' xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    Object.entries(TAGS)
      .map(([key, tag]) => (fields[key] ? `<${tag}>${X(fields[key])}</${tag}>` : ''))
      .join('') +
    (user ? `<cp:lastModifiedBy>${X(user)}</cp:lastModifiedBy>` : '') +
    date('created', meta.created) +
    date('modified', Date.now()) +
    '</cp:coreProperties>'
  )
}

/** @param {any} read zipParts @returns {Promise<Record<string, any>>} */
export async function readCore(read) {
  /** @type {Record<string, string>} */
  const out = {}
  const core = await read('docProps/core.xml').catch(() => null)
  const names = Object.fromEntries(Object.entries(TAGS).map(([key, tag]) => [tag.split(':')[1], key]))
  for (const n of core ? Array.from(core.children) : []) {
    const key = names[n.localName] || (['created', 'modified'].includes(n.localName) ? n.localName : '')
    const text = n.textContent?.trim()
    if (key && text) out[key] = text
  }
  if (out.author === APP) delete out.author
  const custom = await read('docProps/custom.xml').catch(() => null)
  const final = Array.from(custom?.children || []).some(
    p => p.getAttribute('name') === FINAL && /^\s*(1|true)\s*$/i.test(p.textContent || '')
  )
  return { ...out, ...(final ? { final: true } : {}) }
}

/** השדות שבהם מאפייני החיבור שונים מהקובץ נכתבים לתוך ה־core.xml המקורי; השאר נשאר כמו שהיה
 * @param {string} xml @param {any} meta @param {any} was המאפיינים שנקראו מהקובץ */
export function patchCore(xml, meta, was) {
  const now = propsOf(meta)
  let out = xml
  for (const [key, tag] of Object.entries(TAGS)) {
    if (key === 'title' || (now[key] || '') === (was?.[key] || '')) continue
    const own = new RegExp(`<${tag}\\b[^>]*?(?:/>|>[\\s\\S]*?</${tag}>)`),
      made = now[key] ? `<${tag}>${X(now[key])}</${tag}>` : ''
    out = own.test(out) ? out.replace(own, () => made) : out.replace(/<\/[\w]*:?coreProperties>/, end => made + end)
  }
  return out
}

// ---------- סימון כסופי ----------
const FINAL = '_MarkAsFinal'
const CUSTOM = 'docProps/custom.xml'
const FMT = '{D5CDD505-2E9C-101B-9397-08002B2CF9AE}'
const property = pid => `<property fmtid="${FMT}" pid="${pid}" name="${FINAL}"><vt:bool>true</vt:bool></property>`
const FINAL_RE = new RegExp(`<property\\b[^>]*name="${FINAL}"[^>]*>[\\s\\S]*?</property>`)

/** מוסיף או מסיר את הסימון בחבילה @param {(name: string) => string | null} get @param {(name: string, xml: string) => void} set
 * @param {boolean} final */
export function markFinal(get, set, final) {
  const custom = get(CUSTOM)
  if (custom) {
    const bare = custom.replace(FINAL_RE, '')
    const pid = Math.max(1, ...[...bare.matchAll(/\bpid="(\d+)"/g)].map(m => +m[1])) + 1
    const filled = bare.replace(/<\/Properties>|<Properties([^>]*)\/>/, (m, attrs) =>
      attrs == null ? property(pid) + m : `<Properties${attrs}>${property(pid)}</Properties>`
    )
    if (final || bare !== custom) set(CUSTOM, final ? filled : bare)
    return
  }
  if (!final) return
  set(
    CUSTOM,
    `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties"` +
      ` xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">${property(2)}</Properties>`
  )
  const types = get('[Content_Types].xml'),
    rels = get('_rels/.rels')
  if (!types || !rels) return
  set(
    '[Content_Types].xml',
    types.replace(
      '</Types>',
      `<Override PartName="/${CUSTOM}" ContentType="application/vnd.openxmlformats-officedocument.custom-properties+xml"/></Types>`
    )
  )
  set(
    '_rels/.rels',
    rels.replace(
      '</Relationships>',
      '<Relationship Id="rIdKtFinal" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties" Target="docProps/custom.xml"/></Relationships>'
    )
  )
}
