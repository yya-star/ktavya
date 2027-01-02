// @ts-check
// מפתח עניינים במסמך Word: הערכים המסומנים (שדות XE) שבקובץ והמקום של כל אחד, והשורות שהשדה INDEX כותב מהם לפי המתגים שלו.
// הערכים נקראים מהקובץ כמו שהוא נכתב עכשיו, כי סימון שבא מהקובץ אינו נראה בעורך, והוא יכול לעמוד גם בהערה או בתיבת טקסט.
import { X } from '../../io/export/xmlesc.js'
import { stripNikud } from '../../util.js'

/** @typedef {import('./tocRows.js').Look} Look */
/** para, before – הפסקה בגוף (לפי הסדר) ומה שכתוב בה לפני הסימון; ‎-1 – בסוף המסמך. section – מאפייני המקטע
 * @typedef {{ names: string[], see: string, bold: boolean, italic: boolean, type: string, range: boolean,
 *   para: number, before: string, section: string }} Mark */
/** @typedef {{ cols: number, heading: string | null, runin: boolean, sep: string, pages: string, type: string }} IndexSwitches */
/** @typedef {{ name: string, see: string[], marks: number[], subs: Map<string, Group> }} Group */

export const INDEX = /^\s*INDEX\b/i
const LEVELS = 9

/** הטקסט שבמתג: במירכאות, או מילה אחת @param {string} instr @param {string} name */
const valueOf = (instr, name) => {
  const m = new RegExp(`\\\\${name}\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|([^\\s\\\\"]+))?`, 'i').exec(instr)
  return m && (m[1] ?? m[2] ?? '').replace(/\\(.)/g, '$1')
}
/** המתגים בלי מה שבתוך המירכאות @param {string} instr */
const flags = instr => instr.replace(/"(?:[^"\\]|\\.)*"/g, ' ')

/** Word מקבל גם מירכאות מעוגלות @param {string} instr */
const straight = instr => instr.replace(/[“”„]/g, '"')

/** המתגים של המפתח. null – הוא בנוי לפי דבר שאין לו כאן תשובה (סימנייה, חלק מהאותיות, מספר הפרק)
 * @param {string} instr @returns {IndexSwitches | null} */
export function indexSwitches(instr) {
  instr = straight(instr)
  const plain = flags(instr)
  if (/\\[bpsdgkl]/i.test(plain)) return null
  return {
    cols: +(valueOf(instr, 'c') || 0),
    heading: valueOf(instr, 'h'),
    runin: /\\r\b/i.test(plain),
    sep: valueOf(instr, 'e') || ', ',
    pages: ', ',
    type: (valueOf(instr, 'f') || 'i').toLowerCase()
  }
}

/** ערך אחד לפי הקוד שלו, או null @param {string} instr */
function markOf(instr) {
  const m = /^\s*XE\s+(?:"((?:[^"\\]|\\.)*)"|“([^”]*)”|([^\s\\"]+))/i.exec(instr),
    text = m && (m[1] ?? m[2] ?? m[3]),
    names = (text || '')
      .split(/(?<!\\):/)
      .map(t => t.replace(/\\(.)/g, '$1').trim())
      .slice(0, LEVELS)
  while (names.length && !names.at(-1)) names.pop()
  if (!m || !names[0]) return null
  const rest = straight(instr.slice(m[0].length)),
    plain = flags(rest)
  return {
    names,
    see: valueOf(rest, 't') || '',
    bold: /\\b\b/i.test(plain),
    italic: /\\i\b/i.test(plain),
    type: (valueOf(rest, 'f') || 'i').toLowerCase(),
    range: /\\r\b/i.test(plain)
  }
}

const SEEN = { tab: '\t', br: '\n', cr: '\n', noBreakHyphen: '-' }
const read = (/** @type {string} */ xml) => new DOMParser().parseFromString(xml, 'application/xml')
/** כל הסימונים לפי הסדר, והפסקאות של הגוף
 * @param {string} main document.xml @param {{ foot?: string, end?: string }} [notes] @returns {{ marks: Mark[], paras: string[] }} */
export function readMarks(main, notes = {}) {
  /** @type {Mark[]} */
  const marks = [],
    /** @type {string[]} */
    paras = [],
    footnotes = notesOf(notes.foot)
  let waiting = 0 // הסימונים שהמקטע שלהם עוד לא נסגר
  /** @type {{ code: string, seen: boolean }[]} */
  const stack = []
  /** para – הפסקה שבגוף; בתוך הערה או תיבת טקסט המקום הוא של הציון או של התיבה
   * @param {Element} el @param {{ text: string, at: number } | null} para */
  const walk = (el, para) => {
    const name = el.localName,
      add = code => {
        const mark = markOf(code)
        if (mark)
          marks.push({ ...mark, para: para ? para.at : paras.length - 1, before: para ? para.text : '', section: '' })
      },
      hidden = stack.some(f => !f.seen)
    if (name === 'Fallback' || name === 'del' || name === 'moveFrom' || name === 'pPrChange') return
    if (name === 'p' && !para) {
      const own = { text: '', at: paras.length }
      paras.push('')
      // סוף המקטע כתוב במאפייני הפסקה, והוא חל גם על מה שבתוכה
      const props = [...el.children].filter(c => c.localName === 'pPr')
      for (const c of el.children) if (!props.includes(c)) walk(c, own)
      for (const c of props) walk(c, own)
      paras[own.at] = own.text
      return
    }
    if (name === 'sectPr') {
      const xml = new XMLSerializer().serializeToString(el)
      for (; waiting < marks.length; waiting++) marks[waiting].section = xml
      return
    }
    if (name === 'txbxContent') {
      // הטקסט שבתיבה אינו חלק מהפסקה
      const inside = para && { ...para }
      for (const c of el.children) walk(c, inside)
      return
    }
    if (name === 'fldChar') {
      const kind = el.getAttributeNS(el.namespaceURI, 'fldCharType')
      if (kind === 'begin') stack.push({ code: '', seen: false })
      else if (kind === 'separate' && stack.length) stack[stack.length - 1].seen = true
      else if (kind === 'end') add(stack.pop()?.code || '')
    } else if (name === 'instrText') {
      const field = stack.at(-1)
      if (field && !field.seen) field.code += el.textContent
    } else if (name === 'fldSimple') {
      add(el.getAttributeNS(el.namespaceURI, 'instr') || '')
      for (const c of el.children) walk(c, para)
    } else if (name === 'footnoteReference') {
      const note = footnotes.get(el.getAttributeNS(el.namespaceURI, 'id') || '')
      const open = stack.splice(0)
      for (const c of note?.children || []) walk(c, para && { ...para })
      stack.splice(0, stack.length, ...open)
    } else if (name === 't') {
      if (para && !hidden) para.text += el.textContent
    } else if (SEEN[name] && el.parentElement?.localName === 'r') {
      if (para && !hidden) para.text += SEEN[name]
    } else for (const c of el.children) walk(c, para)
  }
  const body = read(main).getElementsByTagNameNS('*', 'body')[0]
  if (body) walk(body, null)
  // הערות סיום עומדות אחרי הכול
  for (const note of notesOf(notes.end).values()) for (const c of note.children) walk(c, { text: '', at: -1 })
  return { marks, paras }

  /** @param {string} [xml] @returns {Map<string, Element>} */
  function notesOf(xml) {
    const out = new Map()
    if (xml?.includes('XE'))
      for (const n of read(xml).documentElement.children) out.set(n.getAttributeNS(n.namespaceURI, 'id') || '', n)
    return out
  }
}

/** הערכים כעץ, לפי א״ב. marks – המקום של כל סימון ברשימה @param {Mark[]} marks @param {boolean} rtl @returns {Group[]} */
function tree(marks, rtl) {
  /** @type {Map<string, Group>} */
  const top = new Map()
  marks.forEach((mark, i) => {
    let level = top,
      /** @type {Group | undefined} */
      group
    for (const name of mark.names) {
      group = level.get(name) || { name, see: [], marks: [], subs: new Map() }
      level.set(name, group)
      level = group.subs
    }
    if (!group) return
    if (!mark.see) group.marks.push(i)
    else if (!group.see.includes(mark.see)) group.see.push(mark.see)
  })
  return sorted(top, new Intl.Collator(rtl ? 'he' : 'en'))
}
/** @param {Map<string, Group>} groups @param {Intl.Collator} by @returns {Group[]} */
const sorted = (groups, by) =>
  [...groups.values()]
    .sort((a, b) => by.compare(a.name, b.name))
    .map(g => ({ ...g, subs: new Map(sorted(g.subs, by).map(s => [s.name, s])) }))

const HEBREW = /[֐-׿]/
export const mostlyHebrew = (/** @type {string[]} */ texts) =>
  texts.filter(t => HEBREW.test(t)).length * 2 >= texts.length

/** העיצוב של ריצה, עם הכיוון של השורה שהיא בה ועם ההדגשה שנקבעה לסימון
 * @param {string} rpr @param {{ rtl: boolean, bold?: boolean, italic?: boolean }} set */
function rprOf(rpr, { rtl, bold = false, italic = false }) {
  let inner = (/^<w:rPr>([\s\S]*)<\/w:rPr>$/.exec(rpr)?.[1] || '').replace(/<w:rtl\b[^>]*\/>/g, '')
  const font = /^(?:<w:(?:rStyle|rFonts)\b[^>]*\/>)*/.exec(inner)?.[0].length || 0
  if (bold || italic) {
    inner =
      inner.slice(0, font) +
      (bold ? '<w:b/><w:bCs/>' : '') +
      (italic ? '<w:i/><w:iCs/>' : '') +
      inner.slice(font).replace(/<w:(?:b|bCs|i|iCs)\b[^>]*\/>/g, m => ((/<w:b/.test(m) ? bold : italic) ? '' : m))
  }
  // הכיוון בא לפני אלה, כסדר ש־Word מצפה לו
  const at = inner.search(/<w:(?:cs|em|lang|eastAsianLayout|specVanish|oMath)\b/)
  if (rtl) inner = at < 0 ? inner + '<w:rtl/>' : inner.slice(0, at) + '<w:rtl/>' + inner.slice(at)
  return inner ? `<w:rPr>${inner}</w:rPr>` : ''
}
const textRun = (/** @type {string} */ text, /** @type {string} */ rpr) =>
  text
    .split('\t')
    .map(part => (part ? `<w:r>${rpr}<w:t xml:space="preserve">${X(part)}</w:t></w:r>` : ''))
    .join(`<w:r>${rpr}<w:tab/></w:r>`)

/** שורות המפתח: המאפיינים והתוכן של כל פסקה
 * @param {Mark[]} marks @param {string[]} pages המספר של כל סימון @param {IndexSwitches} switches
 * @param {(level: number) => Look} look המראה של כל רמה; 0 – האות שלפני הקבוצה
 * @returns {{ ppr: string, body: string }[]} */
export function indexRows(marks, pages, { heading, runin, sep, pages: between }, look) {
  /** @type {{ ppr: string, body: string }[]} */
  const rows = []
  /** הערך עצמו עם המספרים שלו @param {Group} g @param {Look} own @param {boolean} rtl */
  const entry = (g, own, rtl) => {
    const text = rprOf(own.text, { rtl }),
      /** @type {Map<string, string>} */
      shown = new Map()
    for (const i of g.marks) {
      const { bold, italic } = marks[i],
        key = pages[i]
      if (key && !shown.has(key)) shown.set(key, textRun(key, rprOf(own.page, { rtl, bold, italic })))
    }
    return (
      textRun(g.name, text) +
      (shown.size ? textRun(sep, text) + [...shown.values()].join(textRun(between, text)) : '') +
      (g.see.length ? textRun('. ' + g.see.join('; '), text) : '')
    )
  }
  /** @param {Iterable<Group>} groups @param {number} level */
  const write = (groups, level) => {
    for (const g of groups) {
      const own = look(level),
        rtl = HEBREW.test(g.name)
      let body = entry(g, own, rtl)
      if (runin && g.subs.size) {
        const subs = [...g.subs.values()].map(s => entry(s, own, rtl || HEBREW.test(s.name)))
        body += textRun(': ', rprOf(own.text, { rtl })) + subs.join(textRun('; ', rprOf(own.text, { rtl })))
      }
      rows.push({ ppr: own.ppr, body })
      if (!runin) write(g.subs.values(), level + 1)
    }
  }
  const top = tree(marks, mostlyHebrew(marks.map(m => m.names[0])))
  let letter = ''
  for (const g of top) {
    if (heading != null) {
      const first = (/^[^\p{L}\p{N}]*(\p{L})/u.exec(stripNikud(g.name))?.[1] || '').toUpperCase()
      if (first && first !== letter) {
        const own = look(0),
          // בתבנית של המתג אות אחת מוחלפת באות של הקבוצה. תבנית בלי אות היא שורת רווח
          text = heading.replace(/\p{L}/u, first)
        rows.push({ ppr: own.ppr, body: textRun(text, rprOf(own.text, { rtl: HEBREW.test(first) })) })
        letter = first
      }
    }
    write([g], 1)
  }
  return rows
}

/** המראה של השורות: כמו שהיו, ורמה חדשה לפי הסגנון שלה שבקובץ
 * @param {Map<number, Look>} looks @param {Map<string, import('./tocEntries.js').Style>} styles @param {boolean} rtl
 * @returns {(level: number) => Look} */
export function indexLook(looks, styles, rtl) {
  const idOf = name => [...styles].find(([, s]) => s.name === name)?.[0],
    bidi = rtl ? '<w:bidi/>' : ''
  return level => {
    const own = looks.get(level)
    if (own) return own
    const style = idOf(level ? 'index ' + level : 'index heading'),
      near = level ? looks.get(1) : undefined
    return {
      ppr: style
        ? `<w:pPr><w:pStyle w:val="${X(style)}"/>${level ? '' : '<w:keepNext/>'}${bidi}</w:pPr>`
        : level
          ? `<w:pPr>${bidi}<w:spacing w:after="0"/><w:ind w:left="${level * 220}" w:hanging="220"/></w:pPr>`
          : `<w:pPr><w:keepNext/>${bidi}<w:spacing w:before="120" w:after="0"/></w:pPr>`,
      text: near?.text || (level || style ? '' : '<w:rPr><w:b/><w:bCs/></w:rPr>'),
      page: near?.page || ''
    }
  }
}
/** הרמה של שורה במפתח לפי שם הסגנון @param {string} name */
export const indexLevel = name => (name === 'index heading' ? 0 : +(/^index (\d)$/.exec(name)?.[1] || -1))
