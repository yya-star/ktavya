// @ts-check
// הדבקה של אובייקט Word (word_object). הלוח נושא רק את המפתח שלו; המקור נמצא ב־wordPkg. באותו מסמך די במפתח, ולמסמך
// Word אחר עובר גם המקור, עם החלקים שהוא צריך. כשאי אפשר להעביר – מוצגת הודעה, והציון שבמקום האובייקט לא נכנס לטקסט
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { zipParts } from '../io/docx/parts.js'
import { foldCaps } from './dropcap.js'
import { collectParts, parseObject, references } from './objectparts.js'

const KEPT = 'data-ky'
// שייכים למסמך שלהם, ובמסמך אחר היו מצביעים על משהו אחר
const BOUND = ['footnoteReference', 'endnoteReference', 'commentReference', 'numPr', 'altChunk', 'linkedTxbx']
const XMLNS = 'http://www.w3.org/2000/xmlns/',
  MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006'

const decode = (/** @type {Uint8Array | undefined} */ bytes) => (bytes ? new TextDecoder().decode(bytes) : '')
function toB64(/** @type {Uint8Array} */ bytes) {
  let out = ''
  for (let i = 0; i < bytes.length; i += 0x8000)
    out += String.fromCharCode(.../** @type {any} */ (bytes.subarray(i, i + 0x8000)))
  return btoa(out)
}

/** האובייקט כ־XML שעומד בפני עצמו: כל הקידומות מוגדרות בו @param {Element} root */
function standalone(root) {
  const optional = (root.getAttributeNS(MC, 'Ignorable') || '').split(/\s+/).filter(Boolean),
    serializer = new XMLSerializer()
  return [...root.children]
    .map(el => {
      const inside = [el, ...el.getElementsByTagName('*')],
        named = inside.flatMap(x => (x.getAttribute('Requires') || '').split(/\s+/)),
        used = new Set(inside.flatMap(x => [x.prefix, ...[...x.attributes].map(a => a.prefix)])),
        ignorable = optional.filter(prefix => used.has(prefix))
      for (const prefix of [...named, ...ignorable]) {
        const uri = prefix && root.lookupNamespaceURI(prefix)
        if (uri) el.setAttributeNS(XMLNS, 'xmlns:' + prefix, uri)
      }
      if (ignorable.length) el.setAttributeNS(MC, 'mc:Ignorable', ignorable.join(' '))
      return serializer.serializeToString(el)
    })
    .join('')
}

/** @param {Element} root @param {(name: string) => Uint8Array | undefined} read */
function styleNames(root, read) {
  const used = new Set(
    ['pStyle', 'rStyle', 'tblStyle'].flatMap(tag =>
      [...root.getElementsByTagNameNS('*', tag)].map(el => el.getAttribute('w:val'))
    )
  )
  /** @type {Record<string, string>} */
  const names = {}
  if (!used.size) return names
  const styles = new DOMParser().parseFromString(decode(read('word/styles.xml')), 'application/xml')
  for (const style of styles.getElementsByTagNameNS('*', 'style')) {
    const id = style.getAttribute('w:styleId'),
      name = style.getElementsByTagNameNS('*', 'name')[0]?.getAttribute('w:val')
    if (id && name && used.has(id)) names[id] = name
  }
  return names
}

/** מה שמסמך אחר צריך כדי לכתוב את האובייקט. null – אי אפשר להעביר אותו
 * @param {string} raw @param {(name: string) => Uint8Array | undefined} read */
function pack(raw, read) {
  // האלמנט הראשי נמצא בתחילת החלק, ואין צורך לפענח את כולו
  const head = decode(read('word/document.xml')?.subarray(0, 50000)),
    tag = /<w:document\b[^>]*>/.exec(head)?.[0],
    root = tag && parseObject(raw, tag)
  if (!root || BOUND.some(name => root.getElementsByTagNameNS('*', name).length)) return null
  const found = collectParts(
    read,
    references(root).map(a => a.value)
  )
  if (!found) return null
  const parts = Object.fromEntries(
    Object.entries(found.parts).map(([name, { bytes, ...part }]) => [name, { ...part, b64: toB64(bytes) }])
  )
  return { xml: standalone(root), brought: { rels: found.rels, parts, styles: styleNames(root, read) } }
}

/** מריץ את work, וטוען מהקובץ רק את החלקים שהוא מבקש @template T @param {any} zip
 * @param {(read: (name: string) => Uint8Array | undefined) => T} work @returns {Promise<T>} */
async function withParts(zip, work) {
  /** @type {Map<string, Uint8Array | undefined>} */
  const have = new Map()
  for (;;) {
    /** @type {Set<string>} */
    const missing = new Set()
    const result = work(name => {
      if (!have.has(name)) missing.add(name)
      return have.get(name)
    })
    if (!missing.size) return result
    for (const name of missing) have.set(name, (await zip(name, true)) || undefined)
  }
}

/** @typedef {{ xml: string, brought: any, boxTexts?: any }} Packed */
/**
 * המקור של האובייקטים שהועתקו. הוא מוכן רגע אחרי ההעתקה, כי קריאת הקובץ אינה מיידית וההדבקה כן
 * @param {import('prosemirror-model').Slice} slice @param {any} pkg ה־wordPkg של המסמך שממנו מעתיקים
 * @returns {Map<string, Packed>}
 */
export function packObjects(slice, pkg) {
  /** @type {Map<string, Packed>} */
  const packed = new Map(),
    /** @type {Set<string>} */
    keys = new Set()
  slice.content.descendants(n => {
    if (n.type.name === 'word_object' && !n.attrs.grid && pkg?.objects?.[n.attrs.key]) keys.add(n.attrs.key)
  })
  /** @type {any} */
  let zip = null
  const run = async () => {
    for (const key of keys) {
      const raw = pkg.objects[key],
        boxTexts = pkg.boxTexts?.[key]
      zip ||= pkg.brought?.[key] ? null : zipParts(Uint8Array.from(atob(pkg.b64), c => c.charCodeAt(0)).buffer)
      const made = pkg.brought?.[key]
        ? { xml: raw, brought: pkg.brought[key] }
        : await withParts(zip, read => pack(raw, read))
      if (made) packed.set(key, { ...made, boxTexts })
    }
  }
  if (keys.size) setTimeout(() => run().catch(e => services.logError(e, 'docx')))
  return packed
}

/** @param {Element} el */
function kept(el) {
  try {
    const [type, attrs] = JSON.parse(el.getAttribute(KEPT) || '')
    return type === 'word_object' && attrs && typeof attrs === 'object' ? attrs : null
  } catch {
    return null
  }
}

/** מה שבמקום האובייקט: טקסט של תיבה או של טבלה. של ציור – כלום @param {Element} el @param {any} attrs */
function flatten(el, attrs) {
  el.removeAttribute(KEPT)
  if (attrs.math) return void (el.textContent = attrs.label || '')
  if (!attrs.lost && !attrs.grid) return // תיבה או תמונה: מה שכבר כתוב באלמנט
  const lines = attrs.lost ? [] : String(attrs.label || '').split('\n')
  const shown = lines.filter(line => line.trim())
  // האלמנט נשאר, כי הראשון בלוח נושא את פרטי ההעתקה
  el.replaceChildren(...shown.flatMap((line, i) => (i ? [el.ownerDocument.createElement('br'), line] : [line])))
}

/**
 * @param {string} html @param {import('prosemirror-view').EditorView | undefined} view
 * @param {Map<string, Packed> | null} packed המקור של האובייקטים שהועתקו לאחרונה
 */
export function pasteObjects(html, view, packed) {
  const caps = !docState.meta?.word && html?.includes('data-wcap')
  if (!caps && !html?.includes('word_object')) return html
  const doc = new DOMParser().parseFromString(html, 'text/html'),
    pkg = docState.meta?.word ? docState.tab?.wordPkg : null,
    inNote = view?.state.doc.type.name === 'note'
  if (caps) foldCaps(doc)
  let drawings = 0,
    texts = 0,
    formulas = 0,
    guides = 0
  for (const el of doc.querySelectorAll(`[${KEPT}]`)) {
    const attrs = kept(el)
    if (!attrs) continue
    // מהאובייקטים רק נוסחה עומדת גם בהערה
    const target = inNote && !attrs.math ? null : pkg
    const here = (/** @type {string} */ key) => target?.objects && Object.hasOwn(target.objects, key)
    if (here(attrs.key) && (!attrs.grid || here(attrs.grid.table))) continue
    const source = target && packed?.get(attrs.key)
    if (source) {
      target.objects = { ...target.objects, [attrs.key]: source.xml }
      target.brought = { ...target.brought, [attrs.key]: source.brought }
      if (source.boxTexts) target.boxTexts = { ...target.boxTexts, [attrs.key]: source.boxTexts }
      continue
    }
    flatten(el, attrs)
    if (attrs.lost) drawings++
    else if (attrs.ruby) guides++
    else if (attrs.math) formulas++
    else if (!el.querySelector('img')) texts++
  }
  const note = drawings
    ? 'ציור או אובייקט שהיה בטקסט לא הודבק, כי אי אפשר להעביר אותו לכאן. אפשר להעתיק אותו ב־Word.'
    : texts
      ? 'תיבת טקסט או טבלה מורכבת הודבקו כטקסט רגיל.'
      : formulas
        ? 'נוסחה הודבקה כטקסט רגיל.'
        : guides
          ? 'מדריך פונטי הודבק כטקסט רגיל, ומה שמעל המילים בא אחריהן בסוגריים.'
          : ''
  if (note) services.toast(note, [], 7000)
  return doc.body.innerHTML
}

/** הטקסט הפשוט שבלוח: ציון של ציור ושם של תמונה אינם חלק מהטקסט @param {import('prosemirror-model').Slice} slice */
export const clipboardText = slice =>
  slice.content.textBetween(0, slice.content.size, '\n\n', leaf =>
    leaf.type.name === 'word_object' && (leaf.attrs.lost || leaf.attrs.src) ? '' : leaf.type.spec.leafText?.(leaf) || ''
  )
