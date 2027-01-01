// @ts-check
// הטורים של מסמך Word, כמו שהם בקובץ: כל מקטע (w:sectPr) במספר הטורים שלו. בתוך רושם אין במסמך Word מעברי מקטע, והמאפיינים
// יושבים ב־XML השמור של הפסקה האחרונה בכל מקטע. הכול לתצוגה בלבד – הקובץ נשמר כמו שהיה.
import { services } from '../../../ctx/services.js'
import { zipParts } from '../../../io/docx/parts.js'
import { eachSection, lastSection } from '../../../word/wordmode/sections.js'

/** @typedef {{ w: number, h: number, top: number, bottom: number, inner: number, outer: number}} PageSize */
/** @typedef {{ n: number, gap: number, rule: boolean, type: string, notes: number, page: PageSize | null }} Section */

const MAX = 6
const mm = twips => (twips * 25.4) / 1440
const tagOf = (xml, name) => new RegExp(`<w:${name}\\b[^>]*>`).exec(xml)?.[0] || ''
const val = (tag, name = 'val') => new RegExp(`\\bw:${name}="([^"]*)"`).exec(tag)?.[1]

/** הדף של המקטע במ״מ, או null כשהוא לא כתוב או חורג (כמו io/docx/parts.js pageGeometry) @param {string} xml @returns {PageSize | null} */
function readPage(xml) {
  const size = tagOf(xml, 'pgSz'),
    margins = tagOf(xml, 'pgMar'),
    at = (tag, name, other = 0) => mm(Number(val(tag, name) || other) || 0),
    [w, h] = [at(size, 'w'), at(size, 'h')],
    // שוליים עליונים שליליים ב־Word: המרחק קבוע, גם כשהכותרת גבוהה
    [top, bottom] = ['top', 'bottom'].map(k => Math.abs(at(margins, k, 1440))),
    [inner, outer] = ['right', 'left'].map(k => at(margins, k, 1440))
  if (!(w >= 70 && h >= 70 && w <= 600 && h <= 600)) return null
  if (Math.min(inner, outer) < 0 || h - top - bottom < 45 || w - inner - outer < 45) return null
  return { w, h, top, bottom, inner, outer }
}
/** @param {string} xml w:sectPr @returns {Section} */
export function readSection(xml) {
  const cols = tagOf(xml, 'cols'),
    own = [...xml.matchAll(/<w:col\b[^>]*>/g)].map(m => m[0]),
    uneven = /^(0|false|off)$/.test(val(cols, 'equalWidth') || '') && own.length > 0,
    space = uneven ? val(own[0], 'space') : val(cols, 'space')
  return {
    n: Math.max(1, Math.min(MAX, (uneven ? own.length : Number(val(cols, 'num'))) || 1)),
    gap: Math.round(mm(Number(space ?? 720) || 0) * 100) / 100,
    rule: /^(1|true|on)$/.test(val(cols, 'sep') || ''),
    type: val(tagOf(xml, 'type')) || 'nextPage',
    // 0 – טורי ההערות כמו טורי הטקסט, וכך גם כשלא כתוב דבר
    notes: Number(/<w15:footnoteColumns\b[^>]*?:val="(\d+)"/.exec(xml)?.[1]) || 0,
    page: readPage(xml)
  }
}

/** @type {WeakMap<object, { ends: Map<string, Section>, last: Section | null, breaks: Map<string, boolean[]> }>} */
const files = new WeakMap()
function fileSections(pkg) {
  const known = files.get(pkg)
  if (known) return known
  const ends = new Map(),
    breaks = new Map()
  for (const [id, rec] of Object.entries(pkg.orig || {})) {
    const xml = rec?.[1] || ''
    if (xml.includes('<w:sectPr'))
      eachSection(xml, s => {
        ends.set(id, readSection(s))
        return s
      })
    if (/<w:br\b[^>]*w:type="column"/.test(xml))
      breaks.set(
        id,
        [...xml.matchAll(/<w:(?:br|cr)\b[^>]*>/g)].map(m => val(m[0], 'type') === 'column')
      )
  }
  let last = null
  if (pkg.sect == null) readLast(pkg)
  eachSection(pkg.sect || '', s => {
    last = readSection(s)
    return s
  })
  const found = { ends, last, breaks }
  files.set(pkg, found)
  return found
}

// טיוטה ישנה, שהמקטע האחרון לא נשמר בה לבדו: נקרא מהקובץ המקורי שבתוכה, והעמודים מחושבים שוב
async function readLast(pkg) {
  pkg.sect = ''
  try {
    const bytes = Uint8Array.from(atob(pkg.b64), c => c.charCodeAt(0)),
      xml = new TextDecoder().decode(await zipParts(bytes.buffer)('word/document.xml', true)),
      at = lastSection(xml)
    if (at < 0) return
    pkg.sect = xml.slice(at, xml.indexOf('</w:body>', at))
    files.delete(pkg)
    services.pageWrite?.invalidate()
    services.pageWrite?.schedule(0)
  } catch (e) {
    services.logError?.(e, 'pagewrite.wordcols')
  }
}

/**
 * המקטעים לפי המסמך שבעורך. next – איך מתחיל המקטע שאחריו: 'continuous' (Word מאזן את הטורים שלפניו), 'column',
 * 'page' / 'odd' / 'even', או '' בסוף המסמך
 * @param {import('prosemirror-model').Node} doc @param {any} pkg
 * @returns {{ from: number, to: number, next: string, sect: Section }[]}
 */
export function wordRuns(doc, pkg) {
  if (!pkg) return []
  const { ends, last } = fileSections(pkg)
  /** @type {any[]} */
  const runs = []
  let from = 0
  doc.forEach((node, pos) => {
    const sect = ends.get(node.attrs.id)
    if (!sect) return
    runs.push({ from, to: pos + node.nodeSize, sect, next: '' })
    from = pos + node.nodeSize
  })
  if (from < doc.content.size)
    runs.push({ from, to: doc.content.size, next: '', sect: last || { ...readSection(''), type: 'nextPage' } })
  const START = { continuous: 'continuous', nextColumn: 'column', oddPage: 'odd', evenPage: 'even' }
  runs.forEach((r, i) => {
    const after = runs[i + 1]
    if (!after) return
    r.next = START[after.sect.type] || 'page'
    // דף בגודל אחר הוא תמיד עמוד חדש
    const [a, b] = [r.sect.page, after.sect.page]
    if (a && b && (Math.abs(a.w - b.w) > 1 || Math.abs(a.h - b.h) > 1) && !/^(odd|even)$/.test(r.next)) r.next = 'page'
    if (r.next === 'column' && (r.sect.n < 2 || after.sect.n !== r.sect.n)) r.next = 'page'
  })
  return runs
}

/** המקומות שאחרי "מעבר טור" של Word בפסקה @param {import('prosemirror-model').Node} node @param {number} pos @param {any} pkg */
export function columnBreaks(node, pos, pkg) {
  const list = pkg && fileSections(pkg).breaks.get(node.attrs.id)
  if (!list) return []
  /** @type {number[]} */
  const at = []
  node.forEach((c, off) => c.type.name === 'hard_break' && at.push(pos + 1 + off + c.nodeSize))
  // אחרי עריכה של מעברי השורה אי אפשר לדעת מי מהם היה מעבר טור
  return at.length === list.length ? at.filter((_, i) => list[i]) : []
}

const infos = new WeakMap()
/** הטורים לתצוגה, במבנה של plColumns (cols.js); null – אין במסמך טורים. fill – טור מתמלא עד סוף העמוד לפני שעוברים לבא
 * @param {import('prosemirror-model').Node} doc @param {any} pkg */
export function wordColumns(doc, pkg) {
  if (!pkg) return null
  const file = fileSections(pkg),
    known = infos.get(doc)
  if (known?.file === file) return known.info
  const info = make(doc, wordRuns(doc, pkg))
  infos.set(doc, { file, info })
  return info
}
function make(doc, runs) {
  const count = new Map()
  for (const r of runs) if (r.sect.n > 1) count.set(r.sect.n, (count.get(r.sect.n) || 0) + r.to - r.from)
  if (!count.size) return null
  const n = [...count].sort((a, b) => b[1] - a[1])[0][0],
    first = runs.find(r => r.sect.n === n).sect
  /** @type {any[]} */
  const blocks = []
  let i = 0
  doc.forEach((node, pos) => {
    while (i < runs.length - 1 && pos >= runs[i].to) i++
    const { n: c, gap, rule } = runs[i].sect,
      end = pos + node.nodeSize >= runs[i].to ? runs[i].next || 'end' : ''
    const b = { pos, size: node.nodeSize, c, gap, rule, end }
    blocks.push(c > 1 && c !== n ? { ...b, ownGap: gap } : b)
  })
  const own = blocks
    .filter(b => b.c > 1 && b.c !== n)
    .map(b => ({ from: b.pos, to: b.pos + b.size, c: b.c, gap: b.gap, rule: b.rule }))
  return {
    fill: true,
    n,
    gap: first.gap,
    rule: first.rule,
    blocks,
    runs,
    own,
    span: blocks.filter(b => b.c !== n).map(b => [b.pos, b.pos + b.size]),
    mixed: count.size > 1
  }
}

/** מספר הטורים של הערות השוליים של ציון שבמקום pos: כל הערה בתחתית הטור של הציון שלה, אלא אם נקבע בקובץ אחרת
 * @param {any} info @param {number} pos */
export function noteColumns(info, pos) {
  if (!info?.fill) return 1
  const run = info.runs.find(r => pos < r.to)
  return run && run.sect.n === info.n && (!run.sect.notes || run.sect.notes === info.n) ? info.n : 1
}
