// Read only the Word XML parts used by the importer.
import { schema } from './schema.js'
import { newId } from './util.js'

const wordNamespaces = [
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main',
]
const decoder = new TextDecoder()
const word = (node, name) => node?.localName === name && wordNamespaces.includes(node.namespaceURI)
const child = (node, name) => Array.from(node?.children || []).find(item => word(item, name))
const attr = (node, name) => node?.getAttributeNS(node.namespaceURI, name)
const maxPartSize = 16 * 1024 * 1024

function zipParts(buffer) {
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
  return async (name) => {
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
      xml = decoder.decode(out)
    }
    if (/<!DOCTYPE/i.test(xml)) throw new Error('המסמך כולל מבנה XML שאינו נתמך.')
    const parsed = new DOMParser().parseFromString(xml, 'application/xml')
    if (parsed.getElementsByTagName('parsererror').length) throw new Error('אחד מחלקי המסמך פגום.')
    return parsed.documentElement
  }
}

export async function readDocx(buffer) {
  const read = zipParts(buffer)
  const [main, styles, footnotes, endnotes] = await Promise.all(
    ['document', 'styles', 'footnotes', 'endnotes'].map(part => read('word/' + part + '.xml')),
  )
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
  const counts = { footnotes: 0, endnotes: 0, tables: 0 }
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
    if (child(props, 'numPr') || child(child(style, 'pPr'), 'numPr')) warnings.add('מספור רשימות אוטומטי הוסר. טקסט הרשימות נשמר.')
    return { level: Math.min(level, 4), align }
  }
  function inline(node, marks = [], inNote = false) {
    if (word(node, 'pPr') || word(node, 'rPr') || word(node, 'instrText') || word(node, 'del')) return []
    if (word(node, 't')) return node.textContent ? [schema.text(node.textContent, marks)] : []
    if (word(node, 'tab')) return [text('\t')]
    if (word(node, 'br') || word(node, 'cr')) return [line()]
    if (word(node, 'drawing') || word(node, 'pict') || word(node, 'object')) {
      warnings.add('תמונות ואובייקטים מיוצגים באמצעות ציון בטקסט.')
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
      const foot = kind === 'footnoteReference'
      counts[foot ? 'footnotes' : 'endnotes']++
      return [schema.nodes.note.create({ id: newId(), sys: foot ? 's4' : 's5' }, content)]
    }
    return Array.from(node.children).flatMap(c => inline(c, marks, inNote))
  }
  function simpleTable(table) {
    const rows = Array.from(table.children).filter(n => word(n, 'tr'))
    const allRows = table.getElementsByTagNameNS(table.namespaceURI, 'tr')
    if (!rows.length || allRows.length !== rows.length) return null
    const grid = rows.map(row => Array.from(row.children).filter(n => word(n, 'tc')))
    if (!grid[0].length || grid.some(cells => cells.length !== grid[0].length)) return null
    for (const tag of ['vMerge','hMerge','gridSpan','gridBefore','gridAfter','sdt','customXml','ins','del']) {
      if (table.getElementsByTagNameNS(table.namespaceURI, tag).length) return null
    }
    const nodes = grid.map((cells,index) => {
      const header = child(child(rows[index], 'trPr'), 'tblHeader')
      const cellType = header && !['false','0','off'].includes(attr(header,'val')) ? schema.nodes.table_header : schema.nodes.table_cell
      return schema.nodes.table_row.createChecked(null,cells.map(cell => {
        const paragraphs = blocks(cell).map(n => schema.nodes.paragraph.create(n.attrs,n.content))
        return cellType.createAndFill(null, paragraphs)
      }))
    })
    counts.tables++
    return schema.nodes.table.createChecked(null,nodes)
  }
  function blocks(parent) {
    return Array.from(parent.children).flatMap(node => {
      if (word(node, 'p')) {
        const { level, align } = paragraphInfo(node)
        const attrs = { id: newId(), align }
        return [level ? schema.nodes.heading.create({ ...attrs, level, numbered: false }, inline(node)) :
          schema.nodes.paragraph.create(attrs, inline(node))]
      }
      if (word(node, 'tbl')) {
        const table = simpleTable(node)
        if (table) return [table]
        warnings.add('טבלה מורכבת הומרה לפסקאות לפי סדר התאים. יש לבדוק את המבנה לאחר הייבוא.')
      }
      if (word(node, 'sectPr') || word(node, 'del')) return []
      return blocks(node)
    })
  }
  const content = blocks(body)
  const doc = schema.nodes.doc.createChecked(null, content.length ? content : [schema.nodes.paragraph.create()])
  return { doc, counts, warnings: [...warnings] }
}
