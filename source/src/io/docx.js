// Read only the Word XML parts used by the importer.
import { schema } from '../doc/schema.js'
import { newId } from '../util.js'
import { ImageFigure } from '../editor/figure.js'
import { PAGE_SIZES, defaultSystems } from '../doc/model.js'
import { wordContext, styleKey, nodeSig, attrSig } from '../word/wordimport.js'

const wordNamespaces = [
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main',
]
const decoder = new TextDecoder()
const word = (node, name) => node?.localName === name && wordNamespaces.includes(node.namespaceURI)
const child = (node, name) => Array.from(node?.children || []).find(item => word(item, name))
const attr = (node, name) => node?.getAttributeNS(node.namespaceURI, name)
const MATH_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math'
const maxPartSize = 16 * 1024 * 1024

export function zipParts(buffer) {
  const data = new DataView(buffer)
  let end = buffer.byteLength - 22
  for (; end >= Math.max(0, buffer.byteLength - 65557); end--) {
    if (data.getUint32(end, true) === 0x06054b50 && end + 22 + data.getUint16(end + 20, true) === buffer.byteLength) break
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
      local: data.getUint32(offset + 42, true),
    })
    offset += 46 + nameLength + data.getUint16(offset + 30, true) + data.getUint16(offset + 32, true)
  }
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

// תמונות מהמסמך (מ־2.0): קשרי word/_rels/document.xml.rels → קובצי media → כתובת data
const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml' }
// 2.6 (מהביקורת החיצונית): מידות העמוד והשוליים של המקטע האחרון במסמך Word
function pageGeometry(sect, warnings, mirror) {
  const size = child(sect, 'pgSz'), margins = child(sect, 'pgMar')
  const mm = (node, name) => { const value = attr(node, name); return value == null || value === '' ? null : Math.round(Number(value) * 25.4 / 1440 * 10) / 10 }
  const w = mm(size, 'w'), h = mm(size, 'h')
  if (!(w >= 70 && h >= 70 && w <= 600 && h <= 600)) return null
  const preset = Object.entries(PAGE_SIZES).find(([, [pw, ph]]) => Math.abs(pw - w) < 0.6 && Math.abs(ph - h) < 0.6)
  const page = { w, h, size: preset?.[0] || (w + '×' + h + ' מ״מ') }
  const top = mm(margins, 'top'), bottom = mm(margins, 'bottom'), left = mm(margins, 'left'), right = mm(margins, 'right'), gutter = mm(margins, 'gutter') ?? 0
  if ([top, bottom, left, right, gutter].every(v => Number.isFinite(v) && v >= 0) && h - top - bottom >= 45 && w - left - right - gutter >= 45) {
    Object.assign(page, { top, bottom, mirror, inner: mirror ? left : right, outer: mirror ? right : left, gutter })
  } else if (margins) warnings.add('מידות השוליים חורגות מטווח העימוד. לאחר ההמרה יחולו שולי כתביא.')
  return page
}

export const imageSizes = new Map()
async function readImages(read) {
  const rels = await read('word/_rels/document.xml.rels').catch(() => null)
  const out = new Map()
  for (const r of rels?.children || []) {
    if (!/\/image$/.test(r.getAttribute('Type') || '') || r.getAttribute('TargetMode') === 'External') continue
    const target = (r.getAttribute('Target') || '').replace(/^\//, '')
    const path = target.startsWith('word/') ? target : 'word/' + target.replace(/^\.\//, '')
    const mime = IMAGE_TYPES[(path.split('.').pop() || '').toLowerCase()]
    if (!mime) continue
    try {
      const bytes = await read(path, true)
      if (!bytes) continue
      let bin = ''
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000))
      const src = 'data:' + mime + ';base64,' + btoa(bin)
      out.set(r.getAttribute('Id'), src)
      // מידות טבעיות (לחיתוך) ותמונות שלא יעברו חזרה ל־Word (WebP, BMP, SVG) הופכות ל־PNG
      const f = typeof document !== 'undefined' ? await ImageFigure.fromSrc(src).catch(() => null) : null
      if (f) { out.set(r.getAttribute('Id'), f.src); imageSizes.set(f.src, [f.natW, f.natH]) }
    } catch { }
  }
  return out
}

// 2.7: הגדרות כתביא שנשמרו בייצוא (customXml, מרחב urn:ktavya:meta). Word משנה את שמות החלקים בשמירה, לכן מחפשים בכולם
async function readKtavyaMeta(read) {
  for (const name of read.names().filter(n => /^customXml\/[^/]+\.xml$/i.test(n) && !/itemProps/i.test(n))) {
    try {
      const root = await read(name)
      if (root?.localName !== 'ktavya' || root.namespaceURI !== 'urn:ktavya:meta') continue
      const m = JSON.parse(root.textContent)
      if (m && Array.isArray(m.systems) && m.systems.every(s => s && typeof s.id === 'string')) return m
    } catch { }
  }
  return null
}

// שם החיבור מתוך מאפייני הקובץ (docProps/core.xml)
async function readTitle(read) {
  try {
    const core = await read('docProps/core.xml')
    const t = core && Array.from(core.children).find(n => n.localName === 'title')
    return t?.textContent?.trim() || ''
  } catch { return '' }
}

const HIGHLIGHTS = { yellow: '#fff2a8', green: '#c8f0c0', cyan: '#c4eef5', magenta: '#f5c8ef', blue: '#c9d8ff', red: '#ffc9c9', darkYellow: '#efe0a0', lightGray: '#e6e6e6', darkGray: '#cfcfcf', darkGreen: '#bfe0bf', darkCyan: '#bfe3e8', darkMagenta: '#e8c4e8', darkBlue: '#c4cdf0', darkRed: '#f0c4c4' }

import { boxLayers } from '../word/wordobjects.js'

export async function readDocx(buffer, opts = {}) {
  const read = zipParts(buffer)
  const [main, styles, footnotes, endnotes, numbering] = await Promise.all(
    ['document', 'styles', 'footnotes', 'endnotes', 'numbering'].map(part => read('word/' + part + '.xml')),
  )
  imageSizes.clear()
  const images = await readImages(read), title = await readTitle(read)
  const ktMeta = await readKtavyaMeta(read)
  // 2.10: מצב תאימות Word – סגנונות, מספור וגופנים של המסמך עצמו; פסקאות שלא נערכו נשמרות בשמירה כמו במקור
  const WM = opts.word ? await wordContext(read, styles, numbering) : null
  const W = WM ? { styles: {}, chars: {}, orig: {}, notes: {}, objects: {}, boxTexts: {}, tables: {}, styleNum: {} } : null
  const serializer = WM ? new XMLSerializer() : null
  const rootNs = WM && main ? Array.from(main.attributes).filter(a => a.name.startsWith('xmlns')).map(a => a.name + '="' + a.value + '"') : []
  const xmlOf = node => { let x = serializer.serializeToString(node); for (const d of rootNs) x = x.split(' ' + d).join(''); return x }
  let curPara = null
  // 2.7: מערכת הביאורים של כל הערה לפי הסגנון שלה ("כתביא – <שם>", מזהה KtavyaNote_<id>); מערכות שלא מוכרות נוצרות
  const systems = (ktMeta?.systems || defaultSystems()).map(s => ({ ...s }))
  const addedSystems = []
  const sysKey = sid => String(sid).replace(/[^A-Za-z0-9]/g, '') || 'x'
  function systemOf(styleIds, fallback) {
    for (const sid of styleIds.filter(Boolean)) {
      const byId = /^Ktavya(?:Note|Ref)_(\w+)$/.exec(sid)
      if (byId) { const s = systems.find(x => sysKey(x.id) === byId[1]); if (s) return s.id }
      const nm = attr(child(styleMap.get(sid), 'name'), 'val') || ''
      const named = /^כתביא\s*[–-]\s*(.+?)(?:\s*[–-]\s*ציון)?$/.exec(nm.trim())
      if (named) {
        let s = systems.find(x => x.name === named[1].trim())
        if (!s) {
          const base = systems.find(x => x.id === fallback) || defaultSystems()[3]
          let n = 7; while (systems.some(x => x.id === 's' + n)) n++
          s = { ...base, id: 's' + n, name: named[1].trim(), key: '', role: base.role }
          systems.push(s); addedSystems.push(s.name)
        }
        return s.id
      }
    }
    return fallback
  }
  // רוחב אזור הטקסט (לחישוב רוחב התמונות באחוזים)
  const sect = main && Array.from(main.getElementsByTagNameNS(main.namespaceURI, 'sectPr')).at(-1)
  const pgW = +attr(child(sect, 'pgSz'), 'w') || 11906, mar = child(sect, 'pgMar')
  const textW = Math.max(2000, pgW - (+attr(mar, 'left') || 1440) - (+attr(mar, 'right') || 1440)) * 635 // twips → EMU
  // גופן וגודל נפוצים בגוף – לא נהפכים לעיצוב מקומי (כדי שהסגנונות של החיבור ימשיכו לפעול)
  const tally = { font: new Map(), size: new Map() }
  for (const r of main ? Array.from(main.getElementsByTagNameNS(main.namespaceURI, 'r')) : []) {
    const rp = child(r, 'rPr'), len = r.textContent.length
    if (!len) continue
    const f = runFont(rp), z = runSize(rp)
    tally.font.set(f, (tally.font.get(f) || 0) + len); tally.size.set(z, (tally.size.get(z) || 0) + len)
  }
  const common = m => [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  const baseFont = common(tally.font), baseSize = common(tally.size)
  function runFont(rp) { const f = child(rp, 'rFonts'); return f ? attr(f, 'cs') || attr(f, 'ascii') || attr(f, 'hAnsi') || null : null }
  function runSize(rp) { const v = attr(child(rp, 'szCs'), 'val') || attr(child(rp, 'sz'), 'val'); return v ? +v / 2 : null }
  // מספור אוטומטי: numId → abstractNum → סוג המספור לכל רמה
  const abstracts = new Map(), numDefs = new Map()
  for (const n of numbering?.children || []) {
    if (word(n, 'abstractNum')) {
      const lv = new Map()
      for (const l of n.children) if (word(l, 'lvl')) lv.set(+attr(l, 'ilvl'), { fmt: attr(child(l, 'numFmt'), 'val') || 'decimal', text: attr(child(l, 'lvlText'), 'val') || '', start: +(attr(child(l, 'start'), 'val') || 1) })
      abstracts.set(attr(n, 'abstractNumId'), lv)
    }
  }
  for (const n of numbering?.children || []) {
    if (!word(n, 'num')) continue
    const starts = new Map()
    for (const o of n.children) if (word(o, 'lvlOverride')) { const so = child(o, 'startOverride'); if (so) starts.set(+attr(o, 'ilvl'), +attr(so, 'val')) }
    const abs = attr(child(n, 'abstractNumId'), 'val')
    numDefs.set(attr(n, 'numId'), { abs, levels: abstracts.get(abs) || new Map(), starts })
  }
  const numInfo = new WeakMap()
  const body = child(main, 'body')
  if (!word(main, 'document') || !body) throw new Error('לא נמצא גוף מסמך Word תקין.')
  const styleMap = new Map(Array.from(styles?.children || []).filter(n => word(n, 'style')).map(n => [attr(n, 'styleId'), n]))
  const noteParts = { footnoteReference: footnotes, endnoteReference: endnotes }
  const notes = new Map()
  for (const [reference, part] of Object.entries(noteParts)) {
    const kind = reference.replace('Reference', '')
    for (const note of part?.children || []) {
      if (word(note, kind) && !attr(note, 'type')) notes.set(reference + ':' + attr(note, 'id'), note)
    }
  }
  const warnings = new Set()
  let curHeading = false
  const counts = { footnotes: 0, endnotes: 0, tables: 0 }, bySys = {}
  const captions = new Set()
  const line = () => schema.nodes.hard_break.create()
  const text = value => schema.text(value)
  function paragraphInfo(p) {
    const props = child(p, 'pPr')
    const styleId = attr(child(props, 'pStyle'), 'val')
    const style = styleMap.get(styleId)
    const outline = attr(child(props, 'outlineLvl') || child(child(style, 'pPr'), 'outlineLvl'), 'val')
    const named = /^(?:heading|כותרת)[ _-]*([1-9])$/i.exec(attr(child(style, 'name'), 'val') || styleId || '')
    const level = /^[0-8]$/.test(outline || '') ? +outline + 1 : Number(named?.[1] || 0)
    const align = { left: 'left', right: 'right', center: 'center', both: 'justify' }[attr(child(props, 'jc'), 'val')]
    const numPr = child(props, 'numPr') || child(child(style, 'pPr'), 'numPr')
    let num = null
    if (numPr) {
      const numId = attr(child(numPr, 'numId'), 'val'), ilvl = +(attr(child(numPr, 'ilvl'), 'val') || 0)
      if (numId && numId !== '0' && numDefs.has(numId)) num = { numId, ilvl: Math.min(ilvl, 8) }
      else if (numId && numId !== '0') warnings.add('חלק מהמספור האוטומטי לא נמצא בקובץ ולכן לא יובא.')
    }
    if (level > 4) warnings.add('כותרות ברמה 5 ומטה יובאו כרמה 4 (בכתביא יש ארבע רמות כותרת).')
    // כיוון: פסקה בלי bidi שכולה לועזית היא משמאל לימין
    const bidiEl = child(props, 'bidi') || child(child(style, 'pPr'), 'bidi')
    const bidi = bidiEl && !['0', 'false', 'off'].includes(attr(bidiEl, 'val'))
    const txt = p.textContent
    const dir = !bidi && /[A-Za-z]/.test(txt) && !/[\u0590-\u05FF]/.test(txt) ? 'ltr' : null
    const ind = child(props, 'ind'), first = +attr(ind, 'firstLine') || 0
    // 2.6: הזחה תלויה והזחה מההתחלה (בפסקה שאינה ברשימה)
    const hang = +attr(ind, 'hanging') || 0, start = +(attr(ind, 'start') || attr(ind, bidi ? 'right' : 'left')) || 0
    const firstIndent = first > 60 ? Math.round(first / 240 * 10) / 10 : hang > 60 ? -Math.round(hang / 240 * 10) / 10 : null
    const indent = start > 60 && !num ? Math.round(start / 240 * 10) / 10 : null
    const pbb = child(props, 'pageBreakBefore')
    const pageBefore = !!pbb && !['0', 'false', 'off'].includes(attr(pbb, 'val'))
    const kl = child(props, 'keepLines'), keepTogether = !!kl && !['0', 'false', 'off'].includes(attr(kl, 'val')) || null
    const kn = child(props, 'keepNext'), keepNext = !!kn && !['0', 'false', 'off'].includes(attr(kn, 'val')) || null
    const caption = /^caption$|^כיתוב/i.test(attr(child(style, 'name'), 'val') || styleId || '')
    return { level: Math.min(level, 4), align, num, dir, firstIndent, indent, pageBefore, keepTogether, keepNext, caption }
  }
  function inline(node, marks = [], inNote = false) {
    // Preserve the drawing and both compatibility branches when editing neighbouring text.
    // Standalone pictures still use the ordinary editable picture node.
    if (WM && !inNote && ['AlternateContent','drawing','pict'].includes(node.localName)) {
      const box = node.getElementsByTagNameNS('*','txbxContent')[0]
      const pic = node.getElementsByTagNameNS('*','blip')[0] || node.getElementsByTagNameNS('*','imagedata')[0]
      const rns = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
      const src = pic && images.get(pic.getAttributeNS(rns,'embed') || pic.getAttributeNS(rns,'id'))
      let owner = node.parentNode
      while (owner && !word(owner,'p')) owner = owner.parentNode
      const mixed = owner && [...owner.getElementsByTagNameNS('*','t')].some(t => !node.contains(t) && t.textContent.trim())
      if (box || (mixed && src)) {
        const key = newId('obj'), extent = node.getElementsByTagNameNS('*','extent')[0]
        const paras = box ? [...box.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')) : []
        const label = box ? paras.join('\n') : node.getElementsByTagNameNS('*','docPr')[0]?.getAttribute('descr') || 'תמונה'
        if (box) {
          const first=boxLayers(node)[0]
          if(first) W.boxTexts[key]=first.map(row=>row.map(t=>t.textContent))
        }
        const raw = xmlOf(node)
        const props = word(node.parentNode,'r') && child(node.parentNode,'rPr')
        W.objects[key] = word(node.parentNode,'r') ? '<w:r>'+(props ? xmlOf(props) : '')+raw+'</w:r>' : raw
        if (src && !box) counts.images = (counts.images || 0) + 1
        return [schema.nodes.word_object.create({key,label,src:box ? '' : src,w:Number(extent?.getAttribute('cx') || 0)/36000,h:Number(extent?.getAttribute('cy') || 0)/36000})]
      }
    }
    // 2.5: mc:AlternateContent מכיל את אותו אובייקט פעמיים (Choice ו־Fallback) – לוקחים רק אחד
    if (node.localName === 'AlternateContent') {
      const alt = Array.from(node.children).find(c => c.localName === 'Choice') || Array.from(node.children).find(c => c.localName === 'Fallback')
      return alt ? Array.from(alt.children).flatMap(c => inline(c, marks, inNote)) : []
    }
    // 2.5: נוסחה (OMML) – הטקסט שלה נשמר כטקסט רגיל
    if (node.localName === 't' && node.namespaceURI === MATH_NS) { warnings.add('נוסחאות יובאו כטקסט רגיל.'); return node.textContent ? [schema.text(node.textContent, marks)] : [] }
    if (word(node, 'pPr') || word(node, 'rPr') || word(node, 'instrText') || word(node, 'del') || word(node, 'moveFrom') || word(node, 'delText')) return []
    if (word(node, 't')) return node.textContent ? [schema.text(node.textContent, marks)] : []
    if (word(node, 'tab')) return [text('\t')]
    if (word(node, 'noBreakHyphen')) return [schema.text('\u2011', marks)]
    if (word(node, 'sym')) { const c = parseInt(attr(node, 'char') || '', 16); return c && !(c >= 0xF000 && c <= 0xF0FF) ? [schema.text(String.fromCodePoint(c), marks)] : [] }
    if (word(node, 'br') && attr(node, 'type') === 'page') return inNote ? [line()] : [{ split: 'page' }]
    if (word(node, 'br') || word(node, 'cr')) return [line()]
    if (word(node, 'drawing') || word(node, 'pict') || word(node, 'object')) {
      const blip = node.getElementsByTagNameNS('*', 'blip')[0] || node.getElementsByTagNameNS('*', 'imagedata')[0]
      const rid = blip && (blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') || blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'))
      const src = rid && images.get(rid)
      if (src && !inNote) {
        const cx = +(node.getElementsByTagNameNS('*', 'extent')[0]?.getAttribute('cx') || 0)
        const width = cx ? Math.max(10, Math.min(100, Math.round(cx / textW * 100))) : 60
        counts.images = (counts.images || 0) + 1
        // מ־2.2: חיתוך, עטיפה, עיגון לראש/תחתית העמוד וכיתוב (descr)
        const a = { id: newId(), src, width }
        const rect = node.getElementsByTagNameNS('*', 'srcRect')[0]
        if (rect) for (const [k, n] of [['cropL', 'l'], ['cropT', 't'], ['cropR', 'r'], ['cropB', 'b']]) { const v = +(rect.getAttribute(n) || 0) / 1000; if (v > 0 && v < 90) a[k] = Math.round(v * 10) / 10 }
        const anchor = node.getElementsByTagNameNS('*', 'anchor')[0]
        if (anchor) {
          const vAl = anchor.getElementsByTagNameNS('*', 'positionV')[0]?.getElementsByTagNameNS('*', 'align')[0]?.textContent
          const hAl = anchor.getElementsByTagNameNS('*', 'positionH')[0]?.getElementsByTagNameNS('*', 'align')[0]?.textContent
          if (hAl === 'left' || hAl === 'right' || hAl === 'center') a.align = hAl
          if ((vAl === 'top' || vAl === 'bottom') && anchor.getElementsByTagNameNS('*', 'wrapTopAndBottom')[0]) a.anchor = vAl
          else if (anchor.getElementsByTagNameNS('*', 'wrapSquare')[0] || anchor.getElementsByTagNameNS('*', 'wrapTight')[0]) { a.wrap = 'around'; if (a.align === 'center') a.align = 'right' }
          const d = anchor.getElementsByTagNameNS('*', 'docPr')[0]?.getAttribute('descr'); if (d) a.caption = d
        }
        const sz = imageSizes.get(src); if (sz && sz[0]) { a.natW = sz[0]; a.natH = sz[1] }
        return [{ split: 'image', node: schema.nodes.image.create(a) }]
      }
      // 2.5: תיבת טקסט – הטקסט שלה נכנס במקומה (קודם: ציון "[תמונה או אובייקט]", ולעתים פעמיים)
      const box = node.getElementsByTagNameNS('*', 'txbxContent')[0]
      if (box) {
        warnings.add('הטקסט של תיבות טקסט יובא במקומן כטקסט רגיל.')
        const paras = Array.from(box.getElementsByTagNameNS(box.namespaceURI, 'p'))
        return paras.flatMap((p, i) => [...(i ? [line()] : []), ...inline(p, marks, inNote)])
      }
      warnings.add(inNote ? 'תמונות בתוך הערות שוליים מיוצגות באמצעות ציון בטקסט.' : 'חלק מהתמונות והאובייקטים (כמו צורות או תרשימים) מיוצגים באמצעות ציון בטקסט.')
      return [text('[תמונה או אובייקט]')]
    }
    if (word(node, 'hyperlink')) warnings.add('טקסט הקישורים נשמר. כתובות הקישור לא יובאו.')
    if (word(node, 'r')) {
      const props = child(node, 'rPr')
      const enabled = name => {
        const value = child(props, name)
        return value && !['0', 'false', 'off', 'none'].includes(attr(value, 'val'))
      }
      marks = [
        [enabled('b') || enabled('bCs'), 'bold'], [enabled('i') || enabled('iCs'), 'italic'],
        [enabled('u'), 'underline'], [enabled('strike'), 'strike'],
        [attr(child(props, 'vertAlign'), 'val') === 'superscript', 'sup'],
        [attr(child(props, 'vertAlign'), 'val') === 'subscript', 'sub'],
      ].filter(([on]) => on).map(([, kind]) => schema.marks[kind].create())
      // צבע, הדגשת רקע, גופן וגודל שאינם הנפוצים במסמך
      const color = attr(child(props, 'color'), 'val')
      if (color && /^[0-9a-f]{6}$/i.test(color) && !/^0{6}$/.test(color)) marks.push(schema.marks.color.create({ color: '#' + color.toLowerCase() }))
      const hl = attr(child(props, 'highlight'), 'val')
      if (hl && HIGHLIGHTS[hl]) marks.push(schema.marks.highlight.create({ color: HIGHLIGHTS[hl] }))
      if (WM) marks = wordRunMarks(node, props, marks, inNote)
      // בכותרות ובהערות הגופן והגודל באים מהסגנון של כתביא
      else if (!inNote && !curHeading) {
        const f = runFont(props); if (f && f !== baseFont) marks.push(schema.marks.font.create({ family: f }))
        const z = runSize(props); if (z && z !== baseSize && z >= 5 && z <= 72) marks.push(schema.marks.size.create({ pt: z }))
      }
      if (curHeading && !WM) marks = marks.filter(m => m.type.name !== 'bold')
    }
    const kind = node.localName
    if (!inNote && Object.hasOwn(noteParts, kind) && word(node, kind)) {
      const source = notes.get(kind + ':' + attr(node, 'id'))
      if (!source) {
        warnings.add('במסמך נמצא ציון בלי טקסט של הערה.')
        return [text('[הערה חסרה]')]
      }
      const paras = Array.from(source.getElementsByTagNameNS(source.namespaceURI, 'p'))
      const content = paras.flatMap((p, i) => [...(i ? [line()] : []), ...inline(p, [], true)])
      // רווח אחרי ציון ההערה בתחילת הטקסט
      while (content.length && content[0].isText && /^\s/.test(content[0].text)) {
        const rest = content[0].text.replace(/^\s+/, '')
        if (rest) content[0] = schema.text(rest, content[0].marks); else content.shift()
      }
      const foot = kind === 'footnoteReference'
      counts[foot ? 'footnotes' : 'endnotes']++
      const pStyle = paras.length ? attr(child(child(paras[0], 'pPr'), 'pStyle'), 'val') : null
      const rStyle = attr(child(child(node.parentNode, 'rPr'), 'rStyle'), 'val')
      const sys = systemOf([pStyle, rStyle], foot ? 's4' : 's5')
      bySys[sys] = (bySys[sys] || 0) + 1
      const nn = schema.nodes.note.create({ id: newId(), sys }, content)
      if (W && word(node.parentNode, 'r')) W.notes[nn.attrs.id] = [nodeSig(nn), xmlOf(node.parentNode)]
      return [nn]
    }
    return Array.from(node.children).flatMap(c => inline(c, marks, inNote))
  }
  function simpleTable(table) {
    const rows = Array.from(table.children).filter(n => word(n, 'tr'))
    const allRows = table.getElementsByTagNameNS(table.namespaceURI, 'tr')
    if (!rows.length || allRows.length !== rows.length) return null
    const grid = rows.map(row => Array.from(row.children).filter(n => word(n, 'tc')))
    for (const tag of ['hMerge','gridBefore','gridAfter','sdt','customXml','ins','del']) {
      if (table.getElementsByTagNameNS(table.namespaceURI, tag).length) return null
    }
    // 2.5: תא ממוזג לגובה (vMerge) – הטקסט נשאר בתא העליון, ובשורות שמתחתיו תא ריק (קודם כל הטבלה פורקה לפסקאות)
    const vCont = cell => { const m = child(child(cell, 'tcPr'), 'vMerge'); return !!m && attr(m, 'val') !== 'restart' }
    if (table.getElementsByTagNameNS(table.namespaceURI, 'vMerge').length) warnings.add('תאים ממוזגים לגובה יובאו כתא עליון עם הטקסט ותאים ריקים מתחתיו.')
    // תא ממוזג לרוחב (gridSpan) נשמר כתא רחב; כל השורות חייבות להגיע לאותו מספר עמודות
    const span = cell => Math.max(1, +attr(child(child(cell, 'tcPr'), 'gridSpan'), 'val') || 1)
    const widthOf = cells => cells.reduce((a, c) => a + span(c), 0)
    // (2.4: הבדיקה הייתה לפני הגדרת widthOf וזרקה שגיאה בכל טבלה)
    if (!grid[0].length || grid.some(cells => widthOf(cells) !== widthOf(grid[0]))) return null
    const after = []
    const nodes = grid.map((cells,index) => {
      const header = child(child(rows[index], 'trPr'), 'tblHeader')
      const cellType = header && !['false','0','off'].includes(attr(header,'val')) ? schema.nodes.table_header : schema.nodes.table_cell
      return schema.nodes.table_row.createChecked(null,cells.map(cell => {
        const inner = vCont(cell) ? [] : blocks(cell)
        // 2.5: תמונה בתוך תא (תא בכתביא מכיל רק פסקאות) – עוברת אל מתחת לטבלה, ובתא נשאר ציון. קודם נעלמה בלי הודעה.
        const pics = inner.filter(n => n.type.name === 'image')
        if (pics.length) { after.push(...pics); warnings.add('תמונות מתוך תאי טבלה הועברו אל מתחת לטבלה.') }
        const paragraphs = inner.filter(n => n.isTextblock).map(n => schema.nodes.paragraph.create(n.attrs,n.content))
        if (pics.length) paragraphs.push(schema.nodes.paragraph.create({ id: newId() }, schema.text(pics.length > 1 ? '[' + pics.length + ' תמונות מתחת לטבלה]' : '[תמונה מתחת לטבלה]')))
        return cellType.createAndFill(span(cell) > 1 ? { colspan: span(cell) } : null, paragraphs)
      }))
    })
    counts.tables++
    const tableNode = schema.nodes.table.createChecked(null,nodes)
    if (W && !after.length) {
      const first = tableNode.firstChild?.firstChild?.firstChild
      if (first?.attrs.id) W.tables[first.attrs.id] = { pre: Array.from(table.children).filter(n => !word(n, 'tr')).map(xmlOf).join(''), rows: rows.map((r, i) => ({ trPr: child(r, 'trPr') ? xmlOf(child(r, 'trPr')) : '', cells: grid[i].map(c => child(c, 'tcPr') ? xmlOf(child(c, 'tcPr')) : '') })) }
    }
    return [tableNode, ...after]
  }
  function blocks(parent) {
    return Array.from(parent.children).flatMap(node => {
      if (word(node, 'p') && WM) return wordParagraph(node)
      if (word(node, 'p')) {
        const { level, align, num, dir, firstIndent, indent, pageBefore, keepTogether, keepNext, caption } = paragraphInfo(node)
        const make = content => {
          const attrs = { id: newId(), align, dir, firstIndent, indent, keepTogether, keepNext: level ? null : keepNext }
          if (level) return schema.nodes.heading.create({ ...attrs, level, numbered: !!num }, content)
          const p = schema.nodes.paragraph.create(attrs, content)
          if (caption) captions.add(p)
          if (num) numInfo.set(p, num)
          return p
        }
        // מעבר עמוד ותמונה מפצלים את הפסקה (הם צמתי בלוק בכתביא)
        const out = pageBefore ? [schema.nodes.page_break.create({ id: newId() })] : []
        const before = out.length
        let run = []
        const flush = force => { if (run.length || force) out.push(make(run)); run = [] }
        curHeading = !!level
        const parts = inline(node)
        curHeading = false
        for (const x of parts) {
          if (x && x.split) { flush(false); out.push(x.split === 'page' ? schema.nodes.page_break.create({ id: newId() }) : x.node); if (x.split === 'page') counts.pageBreaks = (counts.pageBreaks || 0) + 1 }
          else run.push(x)
        }
        flush(out.length === before)
        return out
      }
      if (word(node, 'tbl')) {
        const table = simpleTable(node)
        if (table) return table
        warnings.add('טבלה מורכבת הומרה לפסקאות לפי סדר התאים. יש לבדוק את המבנה לאחר הייבוא.')
      }
      if (word(node, 'sectPr') || word(node, 'del')) return []
      return blocks(node)
    })
  }
  // פסקאות ממוספרות רצופות הופכות לרשימה (כולל רשימות מקוננות לפי רמה)
  function kindOf(numId, ilvl) {
    const l = numDefs.get(numId)?.levels.get(ilvl) || { fmt: 'decimal', text: '' }
    if (l.fmt === 'bullet') return 'bullet'
    if (/^hebrew/.test(l.fmt)) return /[׳']/.test(l.text) ? 'heb-g' : /\)/.test(l.text) ? 'heb-paren' : 'heb'
    if (/letter/i.test(l.fmt)) return 'alpha'
    return 'decimal'
  }
  const counters = new Map()
  // פסקה בסגנון "כיתוב" מיד אחרי תמונה הופכת לכיתוב של התמונה
  function mergeCaptions(nodes) {
    const out = []
    for (const n of nodes) {
      const prev = out.at(-1)
      if (captions.has(n) && prev?.type.name === 'image' && !prev.attrs.caption && n.textContent.length < 300) { out[out.length - 1] = prev.type.create({ ...prev.attrs, caption: n.textContent.trim() }); continue }
      out.push(n)
    }
    return out
  }
  function groupLists(nodes) {
    const out = []
    let i = 0
    while (i < nodes.length) {
      const n = nodes[i], info = numInfo.get(n)
      if (!info) { out.push(n); i++; continue }
      const run = []
      while (i < nodes.length && numInfo.get(nodes[i])) run.push(nodes[i++])
      out.push(...buildList(run, 0, run.length, Math.min(...run.map(x => numInfo.get(x).ilvl))))
    }
    return out
  }
  function buildList(run, from, to, lvl) {
    const lists = []
    let i = from
    while (i < to) {
      const first = numInfo.get(run[i])
      if (first.ilvl < lvl) break
      // 2.5: ב־Word כמה מופעי מספור (numId) של אותה הגדרה (abstractNum) ממשיכים מונה אחד, אלא אם יש startOverride
      const fdef = numDefs.get(first.numId)
      const kind = kindOf(first.numId, lvl), key = (fdef?.abs != null ? 'a' + fdef.abs : 'n' + first.numId) + ':' + lvl
      const restart = !!fdef?.starts.has(lvl) && !counters.has('n' + first.numId + ':' + lvl)
      const items = []
      while (i < to) {
        const info = numInfo.get(run[i])
        if (info.ilvl < lvl || (info.ilvl === lvl && (kindOf(info.numId, lvl) !== kind || info.numId !== first.numId))) break
        if (info.ilvl > lvl) {
          let j = i; while (j < to && numInfo.get(run[j]).ilvl > lvl) j++
          const nested = buildList(run, i, j, lvl + 1)
          if (items.length) items[items.length - 1].push(...nested)
          else items.push([schema.nodes.paragraph.create({ id: newId() }), ...nested])
          i = j; continue
        }
        items.push([run[i]]); i++
      }
      const listItems = items.map(c => schema.nodes.list_item.create(null, c))
      if (kind === 'bullet') lists.push(schema.nodes.bullet_list.create({ id: newId() }, listItems))
      else {
        const def = numDefs.get(first.numId), start = def?.starts.get(lvl) ?? def?.levels.get(lvl)?.start ?? 1
        const seen = counters.get(key) && !restart
        lists.push(schema.nodes.ordered_list.create({ id: newId(), kind, order: start, cont: !!seen }, listItems))
      }
      counters.set(key, true); counters.set('n' + first.numId + ':' + lvl, true)
      counts.lists = (counts.lists || 0) + 1
    }
    return lists
  }
  // ---------- 2.10: מצב Word ----------
  function wordRunMarks(run, props, marks, inNote) {
    const txt = run.textContent
    const cs = !!child(props, 'rtl') || !!child(props, 'cs') || /[\u0590-\u05FF]/.test(txt) || !/[A-Za-z0-9]/.test(txt)
    const d = WM.rProps(props, {})
    const ps = curPara?.r || WM.dR
    const rs = attr(child(props, 'rStyle'), 'val')
    let eff = ps
    const out = marks.filter(m => !['bold', 'italic'].includes(m.type.name))
    if (rs && !inNote && WM.styleMap.has(rs) && rs !== WM.byName('character', /^Default Paragraph Font$/i)) {
      const key = styleKey(rs), c = WM.charStyle(rs)
      if (!/^(footnote|endnote) reference$/i.test(c.name)) {
        W.chars[key] = c
        out.push(schema.marks.wchar.create({ id: key }))
        eff = { ...ps, font: c.font || ps.font, size: c.size || ps.size }
      }
    }
    if ((cs ? d.bold : d.boldA) === true) out.push(schema.marks.bold.create())
    if ((cs ? d.italic : d.italicA) === true) out.push(schema.marks.italic.create())
    if (inNote) return out
    const font = cs ? d.font : (d.fontA || d.font), size = cs ? d.size : d.sizeA
    const effFont = cs ? eff.font : (eff.fontA || eff.font), effSize = cs ? eff.size : (eff.sizeA || eff.size)
    if (font && font !== effFont) out.push(schema.marks.font.create({ family: font }))
    if (size && size !== effSize && size >= 4 && size <= 96) out.push(schema.marks.size.create({ pt: size }))
    return out
  }
  function wordParagraph(node) {
    const props = child(node, 'pPr')
    const sid = attr(child(props, 'pStyle'), 'val') || WM.defaultParaId
    const R = WM.resolve(sid)
    const d = WM.pProps(props, {})
    const p = { ...R.p, ...d }
    const key = sid ? styleKey(sid) : null
    if (key && !W.styles[key]) {
      W.styles[key] = WM.toKtavya(sid, R.p, R.r)
      if (R.p.num?.numId) W.styleNum[key] = R.p.num.numId + ':' + (R.p.num.ilvl || 0)
    }
    const size = R.r.size || R.r.sizeA || 11
    const em = tw => Math.round(tw / 20 / size * 100) / 100
    const bidi = p.bidi !== false
    const level = p.outline != null && p.outline < 9 ? Math.min(4, p.outline + 1) : 0
    const txt = node.textContent
    const attrs = {
      id: newId(), style: key,
      align: d.jc ? WM.alignOf(d.jc, bidi) : null,
      dir: !bidi && /[A-Za-z]/.test(txt) && !/[\u0590-\u05FF]/.test(txt) ? 'ltr' : null,
      indent: d.ind_start != null ? em(d.ind_start) : null,
      firstIndent: d.first != null ? em(d.first) : d.hang != null ? -em(d.hang) : null,
      spaceBefore: d.before != null ? d.before : null, spaceAfter: d.after != null ? d.after : null,
      lineHeight: d.line && d.lineRule === 'auto' ? Math.round(d.line / 240 * 1000) / 1000 : null,
      lineExact: d.line && d.lineRule && d.lineRule !== 'auto' ? d.line / 20 : null,
      keepNext: d.keepNext ? true : null, keepTogether: d.keepLines ? true : null,
      breakBefore: p.pageBefore ? 'page' : null,
      wnum: d.num?.numId != null ? (d.num.numId === '0' ? '0' : d.num.numId + ':' + (d.num.ilvl || 0)) : null,
    }
    if (d.border || d.bg) warnings.add('מסגרות והצללות שהוגדרו ישירות על פסקאות (ולא בסגנון) אינן מוצגות, אבל נשמרות בקובץ.')
    curPara = R
    const parts = inline(node)
    curPara = null
    const make = content => level ? schema.nodes.heading.create({ ...attrs, id: newId(), level, numbered: false }, content) : schema.nodes.paragraph.create({ ...attrs, id: newId() }, content)
    const out = []
    let run = []
    const flush = force => { if (run.length || force) out.push(make(run)); run = [] }
    for (const x of parts) {
      if (x && x.split) { flush(false); out.push(x.split === 'page' ? schema.nodes.page_break.create({ id: newId() }) : x.node); if (x.split === 'page') counts.pageBreaks = (counts.pageBreaks || 0) + 1 }
      else run.push(x)
    }
    flush(!out.length)
    if (out.length === 1) W.orig[out[0].attrs.id] = [nodeSig(out[0]), xmlOf(node), attrSig(out[0])]
    return out
  }
  if (WM) {
    const top = Array.from(body.children).map(n => n.localName)
    if (top.some(n => n === 'sdt' || n === 'customXml')) warnings.add('פקדי תוכן של Word נפתחים כטקסט רגיל.')
    const hf = read.names().filter(n => /^word\/(header|footer)\d*\.xml$/.test(n))
    const has = tag => main.getElementsByTagNameNS(main.namespaceURI, tag).length > 0
    if (has('ins') || has('del')) warnings.add('במסמך יש שינויים במעקב: הם מוצגים כאילו התקבלו, ונשמרים כמו שהם רק בפסקאות שלא נערכו.')
    if (has('commentRangeStart') || has('commentReference')) warnings.add('הערות (Comments) של Word אינן מוצגות; הן נשמרות בפסקאות שלא נערכו.')
    if (main.getElementsByTagNameNS('*', 'txbxContent').length) warnings.add('תיבות טקסט בגוף הפסקה מוצגות בתצוגה מקורבת. מבנה התיבה נשמר גם כשעורכים טקסט סמוך באותה פסקה. לחיצה כפולה מאפשרת עריכת טקסט בתיבה בעלת פסקה אחת וריצת טקסט אחת. תיבות מעוצבות מורכבות ניתנות לעריכה ב־Word.')
    if (hf.length) warnings.add('הכותרת העליונה והתחתונה (כולל מספרי העמודים) אינן מוצגות בכתביא, אבל נשמרות בקובץ כמו שהן.')
  }
  const content = WM ? mergeCaptions(blocks(body)) : groupLists(mergeCaptions(blocks(body)))
  const doc = schema.nodes.doc.createChecked(null, content.length ? content : [schema.nodes.paragraph.create()])
  const settings = await read('word/settings.xml')
  const mirrorSetting = child(settings, 'mirrorMargins')
  const mirror = !!mirrorSetting && !['0', 'false', 'off'].includes(attr(mirrorSetting, 'val'))
  if (main && main.getElementsByTagNameNS(main.namespaceURI, 'sectPr').length > 1) warnings.add('המסמך כולל כמה מקטעים. מידות המקטע האחרון יכולות לחול על החיבור כולו.')
  const page = sect ? pageGeometry(sect, warnings, mirror) : null
  if (addedSystems.length) warnings.add('נוספו מערכות ביאורים לפי סגנונות ההערות במסמך: ' + addedSystems.join(', ') + '.')
  if (W) {
    W.num = WM.numbering
    W.defaultPara = WM.defaultParaId ? styleKey(WM.defaultParaId) : null
    for (const [k, re] of [['footText', /^footnote text$/i], ['footRef', /^footnote reference$/i], ['endText', /^endnote text$/i], ['endRef', /^endnote reference$/i]]) W[k] = WM.byName(k.endsWith('Ref') ? 'character' : 'paragraph', re)
    for (const st of Object.values(W.styles)) {
      const nid = st.next && Object.keys(Object.fromEntries([...WM.styleMap.keys()].map(i => [styleKey(i), i]))).includes(st.next) ? [...WM.styleMap.keys()].find(i => styleKey(i) === st.next) : null
      if (nid && !W.styles[st.next]) { const R = WM.resolve(nid); W.styles[st.next] = WM.toKtavya(nid, R.p, R.r) }
      else if (!nid) st.next = ''
    }
    const ft = W.footText && WM.resolve(W.footText)
    if (ft) W.noteStyle = WM.toKtavya(W.footText, ft.p, ft.r)
    // סגנונות מהירים של המסמך (גם אם לא בשימוש) – כדי שאפשר יהיה להחיל אותם
    for (const [id, s] of WM.styleMap) {
      if (attr(s, 'type') !== 'paragraph' || !child(s, 'qFormat') || child(s, 'semiHidden') || Object.keys(W.styles).length > 60) continue
      const key = styleKey(id)
      if (W.styles[key]) continue
      const R = WM.resolve(id)
      W.styles[key] = WM.toKtavya(id, R.p, R.r)
      if (R.p.num?.numId) W.styleNum[key] = R.p.num.numId + ':' + (R.p.num.ilvl || 0)
    }
  }
  return { doc, counts, bySys, warnings: [...warnings], title, page, systems, ktMeta, word: W }
}
