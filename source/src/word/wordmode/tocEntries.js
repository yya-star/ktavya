// @ts-check
// מה מופיע בתוכן עניינים של מסמך Word: הפסקאות שהשדה TOC אוסף, לפי המתגים שלו, והמספר שכתוב על כל עמוד.
import { NUMBER_FMTS } from '../../doc/listformat.js'
import { seqName } from '../../io/export/docxfields.js'
import { sectionAtPos, sectionsOf } from './sectionList.js'

/** @typedef {import('prosemirror-model').Node} PMNode */
/** @typedef {{ id: string, pos: number, level: number, number: string, text: string, mark: string, section: number }} Entry */
/** @typedef {{ name: string, outline: number, based: string }} Style */
/** @typedef {{ o: [number, number] | null, u: boolean, t: Map<string, number>, c: string, h: boolean, n: [number, number] | null }} Switches */

const MAX = 9
const range = text => {
  const [from, to = from] = (/(\d)(?:\s*-\s*(\d))?/.exec(text || '') || []).slice(1).filter(Boolean)
  return /** @type {[number, number]} */ (from ? [+from, +to] : [1, MAX])
}

/** המתגים של השדה. null – הוא אוסף לפי דבר שאין לו כאן תשובה (סימנייה, שדות TC) @param {string} instr @returns {Switches | null} */
export function tocSwitches(instr) {
  /** @type {Switches} */
  const out = { o: null, u: false, t: new Map(), c: '', h: false, n: null }
  for (const [, name, , quoted, word] of instr.matchAll(/\\([a-z])(\s*(?:"([^"]*)"|([^\s\\"]+)))?/gi)) {
    const value = quoted ?? word ?? ''
    if (name === 'o') out.o = range(value)
    else if (name === 'u') out.u = true
    else if (name === 'h') out.h = true
    else if (name === 'n') out.n = range(value)
    else if (name === 'c') out.c = value
    else if (name === 't') {
      // שם הסגנון והרמה לסירוגין. המפריד הוא של הגדרות האזור במחשב שבו נכתב הקובץ
      const parts = value.split(/[;,]/).map(x => x.trim())
      for (let i = 0; i + 1 < parts.length; i += 2) out.t.set(parts[i].toLowerCase(), +parts[i + 1] || 1)
    } else if (/[abfl]/.test(name)) return null
  }
  if (!out.o && !out.u && !out.t.size && !out.c) out.o = [1, MAX]
  return out
}

/** הסגנונות שבקובץ @param {string} xml styles.xml @returns {Map<string, Style>} */
export function stylesOf(xml) {
  const out = new Map()
  for (const [, head, body] of xml.matchAll(/<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g)) {
    if (!/w:type="paragraph"/.test(head)) continue
    out.set(/w:styleId="([^"]*)"/.exec(head)?.[1] || '', {
      name: (/<w:name\b[^>]*w:val="([^"]*)"/.exec(body)?.[1] || '').toLowerCase(),
      outline: +(/<w:outlineLvl\b[^>]*w:val="(\d+)"/.exec(body)?.[1] ?? -1),
      based: /<w:basedOn\b[^>]*w:val="([^"]*)"/.exec(body)?.[1] || ''
    })
  }
  return out
}

/** @param {Map<string, Style>} styles @param {string} id */
function outlineOf(styles, id) {
  for (let i = 0; i < 12; i++) {
    const style = styles.get(id)
    if (!style) return 0
    if (style.outline >= 0) return style.outline < MAX ? style.outline + 1 : 0
    const heading = /^heading (\d)$/.exec(style.name)
    if (heading) return +heading[1]
    id = style.based
  }
  return 0
}

/** מה שכתוב בפסקה, בלי מה שנמחק במעקב @param {PMNode} node */
function textOf(node) {
  let text = ''
  node.forEach(c => {
    if (c.marks.some(m => m.type.name === 'del')) return
    if (c.isText) text += c.text
    else if (c.type.name === 'hard_break') text += ' '
    else if (c.type.name === 'xref') text += c.attrs.cache || ''
    else if (c.type.name === 'seq') text += c.attrs.n || ''
  })
  return text.replace(/\s+/g, ' ').trim()
}

/** ה־XML שממנו נקראה כל פסקה. של פסקה שנקראה לכמה חלקים – אצל האחרון @param {any} pkg */
function sources(pkg) {
  /** @type {Map<string, string>} */
  const parted = new Map()
  for (const { ids, xml } of /** @type {any[]} */ (Object.values(pkg.parted || {}))) parted.set(ids.at(-1), xml)
  return id => pkg.orig[id]?.[1] || parted.get(id) || ''
}

const SEQ = /\bSEQ\s+(?:"([^"]+)"|([^\s"\\]+))/gi
/** הסדרות שהפסקה היא כיתוב שלהן: בקובץ שדה SEQ, ובכיתוב שנוסף כאן צומת @param {PMNode} node @param {string} xml */
function captionsIn(node, xml) {
  // Word מחלק לפעמים את הקוד של השדה בין כמה קטעים
  const code = /SEQ/i.test(xml)
      ? [...xml.matchAll(/<w:instrText\b[^>]*>([^<]*)<|w:instr="([^"]*)"|(<w:fldChar\b)/g)]
          .map(m => m[1] ?? m[2] ?? '\n')
          .join('')
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, '&')
      : '',
    names = [...code.matchAll(SEQ)].map(m => m[1] || m[2])
  node.forEach(c => {
    if (c.type.name === 'seq') names.push(seqName(c.attrs.label))
  })
  return names
}
/** הסדרות שבכיתובים של המסמך. סדרה של דבר אחר, כמו מספרי נוסחאות, אין השם שלה כתוב בפסקה
 * @param {PMNode} doc @param {any} pkg @returns {string[]} */
export function captionNames(doc, pkg) {
  const source = sources(pkg),
    names = new Set()
  doc.descendants(node => {
    if (!node.isTextblock) return !node.isLeaf
    const text = textOf(node)
    for (const name of captionsIn(node, source(node.attrs.id)))
      if (text.includes(name.replace(/_/g, ' ')) || node.children.some(c => c.type.name === 'seq')) names.add(name)
    return false
  })
  return [...names]
}

/** @param {PMNode} doc @param {any} meta @param {any} pkg @param {Map<string, Style>} styles @param {Switches} sw
 * @param {{ from: number, to: number }[]} skip תוכני העניינים עצמם @returns {Entry[]} */
export function tocEntriesOf(doc, meta, pkg, styles, sw, skip = []) {
  const source = sources(pkg),
    label = sw.c.toLowerCase(),
    sections = sectionsOf(doc, pkg, meta),
    /** @type {Entry[]} */
    out = []
  const levelOf = (node, xml) => {
    const id = meta.styles.para[node.attrs.style || meta.settings.defaultStyle]?.word || '',
      name = styles.get(id)?.name || '',
      within = (n, [from, to]) => (n >= from && n <= to ? n : 0)
    if (label) return captionsIn(node, xml).some(name => name.toLowerCase() === label) ? 1 : 0
    const heading = +(/^heading (\d)$/.exec(name)?.[1] || 0)
    return (
      (sw.o && heading && within(heading, sw.o)) ||
      sw.t.get(name) ||
      sw.t.get(id.toLowerCase()) ||
      (sw.u && within(ownOutline(node, xml) || outlineOf(styles, id), sw.o || [1, MAX])) ||
      0
    )
  }
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return !node.isLeaf
    const xml = source(node.attrs.id),
      level = skip.some(r => pos >= r.from && pos < r.to) ? 0 : levelOf(node, xml),
      text = level ? textOf(node) : ''
    if (text) {
      const [, number = ''] = (node.attrs.wl || '').split('|')
      out.push({
        id: node.attrs.id,
        pos,
        level,
        number: /[\p{L}\d]/u.test(number) ? number : '',
        text,
        mark: /<w:bookmarkStart\b[^>]*w:name="(_(?:Toc|Ref)[^"]*)"/.exec(xml)?.[1] || '',
        section: sectionAtPos(sections, pos)
      })
    }
    return false
  })
  return out
}
/** רושם מחזיק עד רמה 4, והרמות הבאות רק בקובץ @param {PMNode} node @param {string} xml */
const ownOutline = (node, xml) =>
  node.attrs.outline === 4 ? +(/<w:outlineLvl\b[^>]*w:val="(\d)"/.exec(xml)?.[1] ?? 3) + 1 : node.attrs.outline || 0

/** המספר כמו שהוא כתוב על העמוד @param {number} n @param {string} section */
export function pageLabel(n, section) {
  const fmt = /<w:pgNumType\b[^>]*w:fmt="([^"]*)"/.exec(section)?.[1] || 'decimal'
  return (fmt === 'none' ? NUMBER_FMTS.decimal : NUMBER_FMTS[fmt] || NUMBER_FMTS.decimal).f(n)
}

/** רוחב השורה במקטע, בטוויפים @param {string} section */
export function lineWidth(section) {
  const num = (tag, name) => {
      const found = new RegExp(`<w:${tag}\\b[^>]*w:${name}="(-?\\d+)"`).exec(section)
      return found ? +found[1] : null
    },
    whole = (num('pgSz', 'w') ?? 11906) - (num('pgMar', 'left') ?? 1800) - (num('pgMar', 'right') ?? 1800),
    cols = num('cols', 'num') || 1
  return Math.round((whole - (cols - 1) * (num('cols', 'space') ?? 720)) / cols)
}
