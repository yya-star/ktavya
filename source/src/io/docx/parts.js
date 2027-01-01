// @ts-check
// קריאת חבילת docx: zip, גיאומטריית עמוד, תמונות, מטא־נתונים של רושם, כותרת
import { HINTS_NS } from '../../doc/wordhints.js'
import { useAllOwn } from '../../ornaments/own.js'
import { ImageFigure } from '../../editor/figure.js'
import { PAGE_SIZES } from '../../doc/model.js'
import { twipsToMm } from '../ooxml.js'

// קריאת חלקי ה־XML של Word שהייבוא משתמש בהם בלבד.

const wordNamespaces = [
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main'
]
const decoder = new TextDecoder()
export const word = (node, name) => node?.localName === name && wordNamespaces.includes(node.namespaceURI)
/** הילד הראשון בשם הזה. נקרא עשרות פעמים לכל קטע, ולכן בלי לבנות רשימה @param {any} node @param {string} name */
export function child(node, name) {
  for (let c = node?.firstElementChild; c; c = c.nextElementSibling) if (c.localName === name && word(c, name)) return c
  return undefined
}
export const attr = (node, name) => node?.getAttributeNS(node.namespaceURI, name)
/** מתג של Word (w:b, w:bidi, w:titlePg…) פועל גם בלי ערך */
export const isOn = node => !!node && !['0', 'false', 'off', 'none'].includes(attr(node, 'val') || '')
export const MATH_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math'
const maxPartSize = 16 * 1024 * 1024

export function zipParts(buffer) {
  const data = new DataView(buffer)
  let end = buffer.byteLength - 22
  for (; end >= Math.max(0, buffer.byteLength - 65557); end--) {
    if (data.getUint32(end, true) === 0x06054b50 && end + 22 + data.getUint16(end + 20, true) === buffer.byteLength)
      break
  }
  if (end < 0 || end < buffer.byteLength - 65557 || data.getUint16(end + 4, true) || data.getUint16(end + 6, true)) {
    throw new Error('מבנה קובץ Word אינו תקין.')
  }
  const entries = new Map()
  let offset = data.getUint32(end + 16, true)
  const count = data.getUint16(end + 10, true)
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || data.getUint32(offset, true) !== 0x02014b50) throw new Error('מבנה קובץ Word אינו תקין.')
    const nameLength = data.getUint16(offset + 28, true)
    const name = decoder.decode(new Uint8Array(buffer, offset + 46, nameLength))
    entries.set(name, {
      flags: data.getUint16(offset + 8, true),
      method: data.getUint16(offset + 10, true),
      packed: data.getUint32(offset + 20, true),
      size: data.getUint32(offset + 24, true),
      local: data.getUint32(offset + 42, true)
    })
    offset += 46 + nameLength + data.getUint16(offset + 30, true) + data.getUint16(offset + 32, true)
  }
  // raw – הבתים עצמם; אחרת מסמך XML מפוענח
  /** @type {((name: string, raw?: boolean) => Promise<any>) & { names?: () => string[], has?: (name: string) => boolean }} */
  const reader = async (name, raw = false) => {
    const entry = entries.get(name)
    if (!entry) return null
    const { local, size, packed, method, flags } = entry
    if (size > maxPartSize || flags & 1 || ![0, 8].includes(method) || data.getUint32(local, true) !== 0x04034b50) {
      throw new Error('חלק מקובץ Word גדול מדי, מוצפן או אינו נתמך.')
    }
    const start = local + 30 + data.getUint16(local + 26, true) + data.getUint16(local + 28, true)
    const bytes = new Uint8Array(buffer, start, packed)
    let xml
    if (method === 0) {
      if (packed !== size) throw new Error('אורך חלק במסמך אינו תקין.')
      if (raw) return bytes
      xml = decoder.decode(bytes)
    } else {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
      const reader = stream.getReader()
      const out = new Uint8Array(size)
      let written = 0
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        if (written + value.length > size) {
          await reader.cancel()
          throw new Error('אורך חלק במסמך אינו תקין.')
        }
        out.set(value, written)
        written += value.length
      }
      if (written !== size) throw new Error('חלק במסמך נקטע.')
      if (raw) return out
      xml = decoder.decode(out)
    }
    if (/<!DOCTYPE/i.test(xml)) throw new Error('המסמך כולל מבנה XML שאינו נתמך.')
    const parsed = new DOMParser().parseFromString(xml, 'application/xml')
    if (parsed.getElementsByTagName('parsererror').length) throw new Error('אחד מחלקי המסמך פגום.')
    return parsed.documentElement
  }
  reader.has = name => entries.has(name)
  reader.names = () => [...entries.keys()]
  return reader
}

// תמונות מהמסמך: קשרי word/_rels/document.xml.rels → קובצי media → כתובת data
const IMAGE_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  webp: 'image/webp',
  svg: 'image/svg+xml'
}
const imageType = path => IMAGE_TYPES[(path.split('.').pop() || '').toLowerCase()]
/** קובץ תמונה ככתובת data, או '' כשהסוג לא נתמך @param {Uint8Array} bytes @param {string} path */
export function imageData(bytes, path) {
  const mime = imageType(path)
  if (!mime) return ''
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000))
  return 'data:' + mime + ';base64,' + btoa(bin)
}
export const PICTURE_LOST = 'יש במסמך תמונה מסוג שרושם לא מציג, או מציג רק חלק ממנה. התמונה עצמה נשמרת בקובץ.'
/** כמו imageData, וגם סוגים שדפדפן לא מציג (EMF, ‏WMF, ‏TIFF) מצוירים ל־PNG. '' – אי אפשר להציג
 * @param {Uint8Array} bytes @param {string} path @param {() => void} [missing] נקראת כשחלק מהציור לא נתמך */
export async function pictureData(bytes, path, missing) {
  if (imageType(path)) return imageData(bytes, path)
  const { readablePicture } = await import('../pictures/readable.js')
  const got = await readablePicture(bytes).catch(e => (console.warn('docx: תמונה לא צוירה', path, e), null))
  if (got?.partial) missing?.()
  return got?.src || ''
}
// מידות העמוד והשוליים של המקטע האחרון במסמך Word
export function pageGeometry(sect, warnings, mirror) {
  const size = child(sect, 'pgSz'),
    margins = child(sect, 'pgMar')
  const mm = (node, name) => {
    const value = attr(node, name)
    return value == null || value === '' ? null : twipsToMm(value)
  }
  const w = mm(size, 'w'),
    h = mm(size, 'h')
  if (!(w >= 70 && h >= 70 && w <= 600 && h <= 600)) return null
  const preset = Object.entries(PAGE_SIZES).find(([, [pw, ph]]) => Math.abs(pw - w) < 0.6 && Math.abs(ph - h) < 0.6)
  const page = { w, h, size: preset?.[0] || w + '×' + h + ' מ״מ' }
  const top = mm(margins, 'top'),
    bottom = mm(margins, 'bottom'),
    left = mm(margins, 'left'),
    right = mm(margins, 'right'),
    gutter = mm(margins, 'gutter') ?? 0
  if (
    [top, bottom, left, right, gutter].every(v => Number.isFinite(v) && v >= 0) &&
    h - top - bottom >= 45 &&
    w - left - right - gutter >= 45
  ) {
    Object.assign(page, { top, bottom, mirror, inner: mirror ? left : right, outer: mirror ? right : left, gutter })
    // מרחק הכותרת העליונה והתחתונה מקצה הדף (w:header / w:footer), כמו ב־Word
    const hd = mm(margins, 'header'),
      ft = mm(margins, 'footer')
    if (Number.isFinite(hd) && hd >= 0 && hd < h / 3) page.headerEdge = hd
    if (Number.isFinite(ft) && ft >= 0 && ft < h / 3) page.footerEdge = ft
  } else if (margins) warnings.add('מידות השוליים חורגות מטווח העימוד. לאחר ההמרה יחולו שולי רושם.')
  return page
}

export const imageSizes = new Map()
/** @param {any} read @param {() => void} [missing] נקראת כשמוצג רק חלק מתמונה */
export async function readImages(read, missing) {
  const rels = await read('word/_rels/document.xml.rels').catch(() => null)
  const out = new Map()
  for (const r of rels?.children || []) {
    if (!/\/image$/.test(r.getAttribute('Type') || '') || r.getAttribute('TargetMode') === 'External') continue
    const target = (r.getAttribute('Target') || '').replace(/^\//, '')
    const path = target.startsWith('word/') ? target : 'word/' + target.replace(/^\.\//, '')
    try {
      const bytes = await read(path, true)
      if (!bytes) continue
      const src = await pictureData(bytes, path, missing)
      // בלי אזהרה: במקום התמונה יעמוד ציון, והוא שמזהיר (lostpicture.js)
      if (!src) continue
      out.set(r.getAttribute('Id'), src)
      // מידות טבעיות (לחיתוך) ותמונות שלא יעברו חזרה ל־Word (WebP, BMP, SVG) הופכות ל־PNG
      const f = typeof document !== 'undefined' ? await ImageFigure.fromSrc(src).catch(() => null) : null
      if (f) {
        out.set(r.getAttribute('Id'), f.src)
        imageSizes.set(f.src, [f.natW, f.natH])
      }
    } catch (e) {
      console.warn('docx: תמונה לא נקראה', r.getAttribute('Target'), e)
    }
  }
  return out
}

// הגדרות רושם שנשמרו בייצוא (customXml, מרחב urn:ktavya:meta). Word משנה את שמות החלקים בשמירה, לכן מחפשים בכולם
export async function readKtavyaMeta(read) {
  for (const name of read.names().filter(n => /^customXml\/[^/]+\.xml$/i.test(n) && !/itemProps/i.test(n))) {
    try {
      const root = await read(name)
      if (root?.localName !== 'ktavya' || root.namespaceURI !== 'urn:ktavya:meta') continue
      const m = JSON.parse(root.textContent)
      if (m && Array.isArray(m.systems) && m.systems.every(s => s && typeof s.id === 'string')) {
        useAllOwn(m.ornaments)
        return m
      }
    } catch {}
  }
  return null
}

// רמזי העיצוב של רושם לפסקאות (customXml, מרחב urn:ktavya:hints – doc/wordhints.js)
export async function readKtavyaHints(read) {
  for (const name of read.names().filter(n => /^customXml\/[^/]+\.xml$/i.test(n) && !/itemProps/i.test(n))) {
    try {
      const root = await read(name)
      if (root?.localName !== 'hints' || root.namespaceURI !== HINTS_NS) continue
      const h = JSON.parse(root.textContent)
      if (h && typeof h === 'object') return h
    } catch {}
  }
  return null
}

/** כל האלמנטים בשם הזה, בכל עומק @param {Element} node @param {string} name @returns {Element[]} */
export const all = (node, name) => [...node.getElementsByTagNameNS('*', name)]
/** שמות הסימניות שמתחילות בתוך האלמנט @param {Element} node */
export const bookmarkNames = node => all(node, 'bookmarkStart').map(b => attr(b, 'name') || '')
