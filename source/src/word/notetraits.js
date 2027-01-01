// @ts-check
// מה מבדיל בין ההערות: צבע וגופן, לפיצול של ההערות לסוגים (ui/notes/splitnotes.js). במסמך Word פתוח העורך לא זוכר אותם, והם נקראים מהקובץ
import { zipParts } from '../io/docx/parts.js'
import { stripNikud } from '../util.js'

/** @typedef {{ color: string, font: string }} Traits */
/** @typedef {{ node: any, pos: number }} NoteAt */

const attr = (el, name) => (el && [...el.attributes].find(a => a.localName === name)?.value) || ''
const child = (el, name) => (el ? [...el.children].find(c => c.localName === name) : undefined)
const all = (el, name) => (el ? [...el.getElementsByTagNameNS('*', name)] : [])

/** הצבע והגופן של סגנון, גם כשהם באים מהסגנון שהוא מבוסס עליו @param {Map<string, Element>} styles */
const styleReader = styles => (id, read) => {
  const seen = new Set()
  for (let s = styles.get(id); s && !seen.has(s); s = styles.get(attr(child(s, 'basedOn'), 'val'))) {
    seen.add(s)
    const found = read(child(s, 'rPr'))
    if (found) return found
  }
  return ''
}
const colorOf = rPr => {
  const v = attr(child(rPr, 'color'), 'val')
  return /^[0-9a-f]{6}$/i.test(v) ? '#' + v.toLowerCase() : ''
}
const fontOf = rPr => {
  const f = child(rPr, 'rFonts')
  return attr(f, 'cs') || attr(f, 'ascii')
}

/** ההערות שבקובץ, לפי המזהה שלהן בעורך. הצבע – של הציון, ואם אין לו צבע – של הטקסט; הגופן – של הטקסט
 * @param {any} pkg wordPkg של הלשונית @returns {Promise<Map<string, Traits>>} */
export async function wordTraits(pkg) {
  const parts = zipParts(Uint8Array.from(atob(pkg.b64), c => c.charCodeAt(0)).buffer),
    styles = new Map(
      all(await parts('word/styles.xml'), 'style').map(s => /** @type {[string, Element]} */ ([attr(s, 'styleId'), s]))
    ),
    fromStyle = styleReader(styles),
    file = new Map(
      all(await parts('word/footnotes.xml'), 'footnote').map(n => /** @type {[string, Element]} */ ([attr(n, 'id'), n]))
    ),
    /** @type {Map<string, Traits>} */
    out = new Map()
  /** העיצוב הישיר, ואחריו הסגנון של הריצה ושל הפסקה */
  const trait = (rPr, para, read) =>
    read(rPr) || fromStyle(attr(child(rPr, 'rStyle'), 'val'), read) || fromStyle(para, read)
  for (const [id, record] of Object.entries(pkg.notes || {})) {
    const xml = String(record[1]),
      ref = /<\w+:footnoteReference\b[^>]*?\b\w+:id="(-?\d+)"/.exec(xml)
    if (!ref) continue
    const note = file.get(ref[1]),
      para = child(note, 'p'),
      style = attr(child(child(para, 'pPr'), 'pStyle'), 'val'),
      run = all(note, 'r').find(r => all(r, 't').some(t => t.textContent?.trim())),
      direct = /<\w+:color\b[^>]*?\b\w+:val="([0-9a-f]{6})"/i.exec(xml)?.[1],
      markStyle = /<\w+:rStyle\b[^>]*?\b\w+:val="([^"]*)"/.exec(xml)?.[1] || ''
    out.set(id, {
      color:
        (direct && '#' + direct.toLowerCase()) ||
        fromStyle(markStyle, colorOf) ||
        trait(child(run, 'rPr'), style, colorOf),
      font: trait(child(run, 'rPr'), style, fontOf)
    })
  }
  return out
}

/** בחיבור רושם הצבע והגופן הם של הטקסט הראשון בהערה @param {any} note @returns {Traits} */
export function markTraits(note) {
  let first = null
  note.forEach(c => void (first ||= c.isText && c.text.trim() ? c : null))
  const mark = name => first?.marks.find(m => m.type.name === name)?.attrs
  return { color: (mark('color')?.color || '').toLowerCase(), font: mark('font')?.family || '' }
}

/** הטקסט להשוואה: בלי ניקוד, סימני פיסוק ומירכאות @param {string} s */
const bare = s =>
  stripNikud(s)
    .replace(/["'״׳“”„‘’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** @param {any} note */
export const opening = note => bare(note.textBetween(0, note.content.size, ' ', ' ').slice(0, 200))

/** המילה הראשונה של ההערות, כשהיא חוזרת בכמה מהן @param {NoteAt[]} notes @param {number} [max] */
export function commonOpenings(notes, max = 4) {
  const count = new Map()
  for (const { node } of notes) {
    const word = opening(node).split(' ')[0]
    if (word.length > 1) count.set(word, (count.get(word) || 0) + 1)
  }
  return [...count]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([word]) => word)
}

/** ההערות בקבוצות, מהגדולה לקטנה. מפתח ריק – אין להערה הסימן הזה, והקבוצה הזו אחרונה
 * @param {NoteAt[]} notes @param {(n: NoteAt) => string} keyOf @returns {{ key: string, notes: NoteAt[] }[]} */
export function groupNotes(notes, keyOf) {
  const groups = new Map()
  for (const n of notes) {
    const key = keyOf(n)
    groups.set(key, [...(groups.get(key) || []), n])
  }
  return [...groups]
    .map(([key, notes]) => ({ key, notes }))
    .sort((a, b) => (a.key ? 0 : 1) - (b.key ? 0 : 1) || b.notes.length - a.notes.length)
}

/** לפי מילות הפתיחה שנכתבו. כשכמה מתאימות, הארוכה קובעת @param {string[]} phrases @returns {(n: NoteAt) => string} */
export function byOpening(phrases) {
  const list = phrases
    .map(text => ({ text: text.trim(), plain: bare(text) }))
    .filter(p => p.plain)
    .sort((a, b) => b.plain.length - a.plain.length)
  return ({ node }) => {
    const start = opening(node) + ' '
    return list.find(p => start.startsWith(p.plain + ' '))?.text || ''
  }
}

const HUES = [
  [15, 'אדום'],
  [45, 'כתום'],
  [70, 'צהוב'],
  [165, 'ירוק'],
  [200, 'תכלת'],
  [255, 'כחול'],
  [330, 'סגול'],
  [361, 'אדום']
]
/** שם של צבע, לשם הסוג החדש @param {string} hex */
export function colorName(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)),
    max = Math.max(r, g, b),
    d = max - Math.min(r, g, b)
  if (d < 25) return max < 60 ? 'שחור' : max > 225 ? 'לבן' : 'אפור'
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return String(HUES.find(([to]) => h * 60 < Number(to))?.[1])
}
