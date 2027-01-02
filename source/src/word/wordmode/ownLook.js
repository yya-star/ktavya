// @ts-check
// גופן וגודל שכתובים ישירות בטקסט של הקובץ, והיו זהים לסגנון. בקריאה הם לא נעשים סימן, כי אין בהם הבדל. כשערכת סגנונות או
// ערכת גופנים משנה את הסגנון, הטקסט הזה נשאר כמו שהיה, וכאן הוא מקבל סימן. הסימן (ref שמתחיל ב־=) אינו עריכה: הוא לא נכנס
// לחתימות של הפסקה (doc/lateattrs.js), והקובץ נשאר כמו שהוא
import { elementText, withoutElement } from '../../io/docx/xmltext.js'
import { innerOf, parts } from './styles.js'
import { match, newItems } from './contentPatch.js'

/** @typedef {{ font: string, size: number, effFont: string, effSize: number, ref: string }} Own font, size – מה שכתוב ישירות;
 *   effFont, effSize – מה שהיה בלעדיו */
/** @typedef {{ WM: any, para: Map<string, any> }} Shown */

const HEBREW = /[\u0590-\u05FF]/
const DEFAULT_CHAR = /^Default Paragraph Font$/i
const NOTE_REF = /^(footnote|endnote) reference$/i
const ENTITIES = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })
const plain = text =>
  text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) =>
    dec || hex ? String.fromCodePoint(dec ? +dec : parseInt(hex, 16)) : ENTITIES[name] || all
  )
const attrIn = (xml, name) => new RegExp(`\\bw:${name}="([^"]*)"`).exec(xml)?.[1] || ''

/** מה שכתוב בריצה ומה שהסגנונות נותנים לה, לפי אותם כללים של הקריאה (io/docx/wordpara.js wordRunMarks)
 * @param {any} WM @param {string} props תכולת ה־rPr @param {string} text @param {string} style הסגנון של הפסקה @param {boolean} inNote
 * @returns {Own} */
function ownOf(WM, props, text, style, inNote) {
  const own = parts(props),
    cs = own.has('rtl') || own.has('cs') || HEBREW.test(text) || !/[A-Za-z0-9]/.test(text),
    d = readProps(WM, ['rFonts', 'sz', 'szCs'].map(name => own.get(name) || '').join('')),
    { r } = WM.resolve(style),
    char = attrIn(own.get('rStyle') || '', 'val')
  let eff = r
  if (char && !inNote && WM.styleMap.has(char)) {
    const c = WM.charStyle(char)
    if (!DEFAULT_CHAR.test(c.name) && !NOTE_REF.test(c.name))
      eff = { ...r, font: c.font || r.font, size: c.size || r.size }
  }
  return {
    font: (cs ? d.font : d.fontA || d.font) || '',
    size: (cs ? d.size : d.sizeA) || 0,
    effFont: (cs ? eff.font : eff.fontA || eff.font) || '',
    effSize: (cs ? eff.size : eff.sizeA || eff.size) || 0,
    ref: (cs || !d.fontA ? d.fontRef : d.fontARef) || ''
  }
}
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
/** @type {WeakMap<any, Map<string, any>>} לכל קריאה של הסגנונות: אותו עיצוב חוזר באלפי ריצות */
const read = new WeakMap()
function readProps(WM, xml) {
  const known = read.get(WM) || new Map()
  read.set(WM, known)
  if (!known.has(xml)) {
    const root = new DOMParser().parseFromString(`<w:rPr xmlns:w="${W}">${xml}</w:rPr>`, 'application/xml')
    known.set(xml, WM.rProps(root.documentElement, {}))
  }
  return known.get(xml)
}

/** הטקסט של פסקה בקובץ, אות אחר אות, עם העיצוב של הריצה שלה @param {string} xml
 * @returns {{ items: string[], runs: { props: string, text: string }[], at: number[], style: string }} */
function textOf(xml) {
  let body = withoutElement(xml, 'w:pPr')
  // טקסט שבתוך ציור או תיבה אינו של הפסקה
  for (const name of ['mc:AlternateContent', 'w:drawing', 'w:pict', 'w:object'])
    for (let next = withoutElement(body, name); next !== body; next = withoutElement(body, name)) body = next
  const items = [],
    runs = [],
    at = []
  for (const [run] of body.matchAll(/<w:r[ >][\s\S]*?<\/w:r>/g)) {
    const text = [
      ...withoutElement(run, 'w:rPr').matchAll(/<w:(?:t|delText)(?:\s[^>]*)?>([^<]*)<\/w:(?:t|delText)>|<w:tab\/>/g)
    ]
      .map(m => (m[1] == null ? '\t' : plain(m[1])))
      .join('')
    if (!text) continue
    runs.push({ props: innerOf(run, 'rPr'), text })
    for (let i = 0; i < text.length; i++) {
      items.push(text[i])
      at.push(runs.length - 1)
    }
  }
  return { items, runs, at, style: attrIn(elementText(elementText(xml, 'w:pPr'), 'w:pStyle'), 'val') }
}

/** הקטעים בקובץ שמהם בא הצומת @param {any} pkg @param {Record<string, string>} noteParts footnotes.xml ו־endnotes.xml */
export function sourcesOf(pkg, noteParts) {
  const split = new Map()
  for (const { ids, records } of Object.values(pkg.parted || {}))
    ids.forEach((id, i) => records?.[i] && split.set(id, records[i][1]))
  /** @param {any} node @returns {string[]} */
  return node => {
    const { id } = node.attrs
    if (node.type.name !== 'note') return [pkg.orig?.[id]?.[1] || split.get(id)].filter(Boolean)
    const ref = /<w:(footnote|endnote)Reference\b[^>]*\bw:id="(-?\d+)"/.exec(pkg.notes?.[id]?.[1] || '')
    if (!ref) return []
    const note = new RegExp(`<w:${ref[1]}\\b[^>]*\\bw:id="${ref[2]}"[\\s\\S]*?</w:${ref[1]}>`).exec(
      noteParts[ref[1]] || ''
    )
    return note?.[0].match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []
  }
}

const isOwn = mark => String(mark?.attrs.ref || '').startsWith('=')
/** סימון הטקסט שהעיצוב הישיר שלו כבר אינו כמו הסגנון, והסרת הסימון כשהם שוב זהים
 * @param {any} tr @param {(node: any) => string[]} sources @param {Shown} file המראה שבקובץ @param {Shown} now
 * @param {Record<string, any>} styles הסגנונות שמוצגים עכשיו, גם אחרי מה שהמשתמש שינה בהם @returns {boolean} */
export function markOwnLook(tr, sources, file, now, styles) {
  let changed = false
  const { schema } = tr.doc.type
  /** @type {Map<string, { font?: any, size?: any }>} */
  const looks = new Map()
  const lookOf = ({ props, text }, style, shown, inNote) => {
    const key = [style, shown, inNote, HEBREW.test(text), /[A-Za-z0-9]/.test(text), props].join('\n')
    if (looks.has(key)) return looks.get(key)
    const was = ownOf(file.WM, props, text, style, inNote),
      is = ownOf(now.WM, props, text, file.WM.styleMap.has(shown) ? shown : style, inNote),
      edited = Object.values(styles).find(st => st.word === shown),
      given = now.para.get(shown),
      look = {}
    // מה שהמשתמש שינה בסגנון גובר על מה שהערכה נותנת
    const shownNow = (key, value) => (edited && given && edited[key] !== given[key] ? edited[key] : value)
    if (was.font && was.font === was.effFont && is.font !== shownNow('font', is.effFont))
      look.font = schema.marks.font.create({ family: is.font, ref: '=' + is.ref })
    if (was.size && was.size === was.effSize && is.size !== shownNow('size', is.effSize))
      look.size = schema.marks.size.create({ pt: is.size, ref: '=' })
    looks.set(key, look)
    return look
  }
  tr.doc.descendants((node, pos) => {
    const inNote = node.type.name === 'note'
    if (!node.isTextblock && !inNote) return
    const xml = sources(node).filter(part => /<w:(?:rFonts|sz|szCs)\b/.test(part))
    if (!xml.length) return
    /** העיצוב הישיר של כל אות בצומת @type {Map<number, { font?: any, size?: any }>} */
    const wanted = new Map(),
      all = { items: /** @type {string[]} */ ([]), looks: /** @type {any[]} */ ([]) }
    const shown = !inNote && styles[node.attrs.style]?.word
    for (const part of xml) {
      const { items, runs, at, style } = textOf(part),
        own = style || file.WM.defaultParaId,
        made = runs.map(run => lookOf(run, own, shown || own, inNote))
      for (let i = 0; i < items.length; i++) {
        all.items.push(items[i])
        all.looks.push(made[at[i]])
      }
    }
    if (all.looks.some(look => look.font || look.size)) {
      const { items, where } = newItems([node])
      match(all.items, items).forEach((to, i) => {
        if (to >= 0 && where[to]) wanted.set(where[to].from, all.looks[i])
      })
    }
    node.forEach((child, from) => {
      if (!child.isText) return
      for (const name of /** @type {const} */ (['font', 'size'])) {
        const mark = child.marks.find(m => m.type.name === name)
        if (mark && !isOwn(mark)) continue
        const start = pos + 1 + from,
          size = child.nodeSize,
          at = i => wanted.get(from + i)?.[name]
        for (let i = 0, j; i < size; i = j) {
          const next = at(i)
          for (j = i + 1; j < size && at(j) === next;) j++
          if (next ? mark && next.eq(mark) : !mark) continue
          if (next) tr.addMark(start + i, start + j, next)
          else tr.removeMark(start + i, start + j, schema.marks[name])
          changed = true
        }
      }
    })
  })
  return changed
}
