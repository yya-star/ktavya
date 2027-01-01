// @ts-check
// כתיבה של אובייקט שהודבק: עותק נוסף באותו מסמך, או אובייקט שהגיע ממסמך אחר. ב־Word לכל ציור מזהה משלו, ולכל תרשים חלק
// משלו בקובץ; הפניה כפולה גורמת ל־Word להודיע שהקובץ פגום. תמונה יכולה לשמש כמה ציורים
import { strToU8 } from 'fflate'
import { X } from '../../io/export/xmlesc.js'
import { collectParts, moveDrawing, parseObject, references } from '../objectparts.js'

const VML = 'urn:schemas-microsoft-com:vml',
  OFFICE = 'urn:schemas-microsoft-com:office:office'
// מזהים שקיימים פעם אחת במסמך, ו־Word נותן חדשים במקומם
const ONCE = new Set(['w14:paraId', 'w14:textId', 'wp14:anchorId', 'wp14:editId', 'w14:anchorId', 'w14:editId'])
const decode = (/** @type {Uint8Array} */ bytes) => new TextDecoder().decode(bytes)
const isImage = (/** @type {{ type: string }} */ rel) => rel.type.endsWith('/image')

/**
 * @param {{ doc: import('prosemirror-model').Node, pkg: any, files: Record<string, Uint8Array>, documentElement: string,
 *   text: (name: string) => string | null, freeRel: (base: string) => string, freeDrawing: () => number,
 *   rels: string[], noteParts: Record<string, any> }} o
 * @returns {(key: string, raw: string) => string}
 */
export function objectPlacer({ doc, pkg, files, documentElement, text, freeRel, freeDrawing, rels, noteParts }) {
  /** @type {Map<string, number>} */
  const count = new Map()
  doc.descendants(n => {
    if (n.type.name === 'word_object') count.set(n.attrs.key, (count.get(n.attrs.key) || 0) + 1)
  })
  const declared = [...documentElement.matchAll(/\sxmlns(?::\w+)?="[^"]*"/g)].map(m => m[0]),
    /** @type {Map<string, string>} */
    shared = new Map() // תמונה שכבר נכנסה לקובץ: כל העותקים מפנים אליה
  let styleIds

  /** @param {string} name */
  function freeName(name) {
    const [, base, ext] = /^(.*?)\d*(\.\w+)$/.exec(name) || ['', name, '']
    let k = 1
    while (files[base + k + ext]) k++
    return base + k + ext
  }

  /** @param {{ rels: any[], parts: Record<string, any> }} found @param {string} owner @param {boolean} own */
  function addParts(found, owner, own) {
    /** @type {Map<string, string>} */
    const ids = new Map(),
      names = new Map()
    for (const rel of found.rels) {
      const image = owner + ' ' + rel.id
      if (own && (isImage(rel) || !rel.part)) ids.set(rel.id, rel.id)
      else if (shared.has(image)) ids.set(rel.id, /** @type {string} */ (shared.get(image)))
      else {
        ids.set(rel.id, freeRel('rIdKtObject'))
        if (isImage(rel)) shared.set(image, /** @type {string} */ (ids.get(rel.id)))
        write(rel)
      }
    }
    /** @param {string} name @returns {string} */
    function add(name) {
      if (names.has(name)) return names.get(name)
      const part = found.parts[name],
        made = freeName(name),
        bytes = part.bytes || Uint8Array.from(atob(part.b64), c => c.charCodeAt(0))
      names.set(name, made)
      files[made] = bytes
      files['[Content_Types].xml'] = strToU8(
        decode(files['[Content_Types].xml']).replace(
          '</Types>',
          () => `<Override PartName="/${X(made)}" ContentType="${X(part.type)}"/></Types>`
        )
      )
      if (part.rels.length) {
        const cut = made.lastIndexOf('/') + 1
        files[made.slice(0, cut) + '_rels/' + made.slice(cut) + '.rels'] = strToU8(
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            part.rels.map(rel => relation(rel, rel.id)).join('') +
            '</Relationships>'
        )
      }
      return made
    }
    function relation(rel, id) {
      const to = rel.part ? `Target="/${X(add(rel.part))}"` : `Target="${X(rel.target)}" TargetMode="External"`
      return `<Relationship Id="${X(id)}" Type="${X(rel.type)}" ${to}/>`
    }
    function write(rel) {
      rels.push(relation(rel, ids.get(rel.id)))
    }
    for (const rel of found.rels)
      if (rel.type.endsWith('/diagramData') && names.has(rel.part)) {
        const name = names.get(rel.part)
        files[name] = strToU8(moveDrawing(decode(files[name]), ids))
      }
    return ids
  }

  /** @param {Element} root */
  function renew(root) {
    /** @type {Map<string, string>} */
    const shapes = new Map(),
      all = [...root.getElementsByTagName('*')]
    for (const el of all) {
      for (const a of [...el.attributes]) if (ONCE.has(a.name)) el.removeAttributeNode(a)
      if (el.localName === 'docPr') el.setAttribute('id', String(freeDrawing()))
      if (el.namespaceURI === VML && el.localName !== 'shapetype') {
        const id = el.getAttribute('id')
        if (id) {
          shapes.set(id, 'KtShape' + freeDrawing())
          el.setAttribute('id', /** @type {string} */ (shapes.get(id)))
        }
        el.removeAttributeNS(OFFICE, 'spid')
      }
      if (el.localName === 'id' && el.parentElement?.localName === 'sdtPr') el.remove()
      if (/^(bookmark(Start|End)|comment(RangeStart|RangeEnd|Reference))$/.test(el.localName)) el.remove()
      const kind = /^(foot|end)noteReference$/.exec(el.localName)?.[1]
      const part = kind && noteParts[kind + 'note'],
        item = part?.items.get(el.getAttribute('w:id'))
      if (item) {
        const id = part.next++
        part.added.push(item.replace(/\bw:id="-?\d+"/, `w:id="${id}"`).replace(/ w14:(para|text)Id="[^"]*"/g, ''))
        el.setAttribute('w:id', String(id))
      }
    }
    for (const el of all)
      if (el.localName === 'OLEObject') {
        el.setAttribute('ShapeID', shapes.get(el.getAttribute('ShapeID') || '') || el.getAttribute('ShapeID') || '')
        el.setAttribute('ObjectID', '_' + (1700000000 + freeDrawing()))
      }
  }

  /** סגנון ממסמך אחר: זה שבאותו שם כאן, ואם אין – בלי סגנון @param {Element} root @param {Record<string, string>} names */
  function restyle(root, names) {
    if (!styleIds) {
      styleIds = new Map()
      const xml = text('word/styles.xml')
      const styles = xml && new DOMParser().parseFromString(xml, 'application/xml')
      for (const style of styles ? styles.getElementsByTagNameNS('*', 'style') : [])
        styleIds.set(
          style.getElementsByTagNameNS('*', 'name')[0]?.getAttribute('w:val')?.toLowerCase(),
          style.getAttribute('w:styleId')
        )
    }
    for (const tag of ['pStyle', 'rStyle', 'tblStyle'])
      for (const el of [...root.getElementsByTagNameNS('*', tag)]) {
        const id = styleIds.get(names[el.getAttribute('w:val') || '']?.toLowerCase())
        if (id) el.setAttribute('w:val', id)
        else el.remove()
      }
  }

  return (key, raw) => {
    const brought = pkg.brought?.[key]
    if (!brought && count.get(key) === 1) return raw
    const root = parseObject(raw, documentElement)
    if (!root) return raw
    const links = references(root),
      found =
        brought ||
        collectParts(
          name => files[name],
          links.map(a => a.value)
        )
    if (found) {
      const ids = addParts(found, brought ? key : '', !brought)
      for (const a of links) a.value = ids.get(a.value) || a.value
    }
    if (brought) restyle(root, brought.styles)
    renew(root)
    const serializer = new XMLSerializer()
    let xml = [...root.children].map(el => serializer.serializeToString(el)).join('')
    for (const d of declared) xml = xml.split(d).join('')
    return xml
  }
}
