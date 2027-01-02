// @ts-check
// תוכן עניינים במסמך Word הוא פסקאות רגילות בתוך שדה TOC אחד: תחילת השדה בשורה הראשונה, והסוף בשורה האחרונה או בפסקה
// שאחריה. כאן נמצא השדה, ונכתבות השורות החדשות שלו בצורה של השורות שהיו בו.
import { X } from '../../io/export/xmlesc.js'
import { parseObject } from '../objectparts.js'

/** @typedef {import('prosemirror-model').Node} PMNode */
/** @typedef {import('./tocEntries.js').Entry} Entry */
/** @typedef {import('./tocEntries.js').Style} Style */
/** paras – הפסקאות של השדה לפי הסדר; whole – אין ביניהן פסקה שנקראה לכמה חלקים
 * @typedef {{ from: number, to: number, instr: string, xmls: string[], paras: { pos: number, node: PMNode }[], whole: boolean }} TocField */
/** @typedef {{ ppr: string, text: string, page: string }} Look */
/** @typedef {{ head: string, before: string, tail: string, after: string, looks: Map<number, Look>, start: boolean, end: boolean }} TocParts */
// start, end – תחילת השדה וסופו בפסקה משלהם, שאין בה שורה

const is = (el, name) => el?.localName === name,
  kids = (el, name) => [...el.children].filter(c => is(c, name)),
  all = (el, name) => [...el.getElementsByTagNameNS('*', name)],
  attr = (el, name) => el?.getAttributeNS(el.namespaceURI, name) ?? '',
  out = el => new XMLSerializer().serializeToString(el).replace(/ xmlns(:\w+)?="[^"]*"/g, '')

export const TOC = /^\s*TOC\b/i

/** תוכני העניינים שבמסמך, וגם רשימות האיורים; או שדה אחר של שורות, לפי הקוד שלו
 * @param {PMNode} doc @param {any} pkg @param {RegExp} [code] @returns {TocField[]} */
export function findTocs(doc, pkg, code = TOC) {
  /** @type {TocField[]} */
  const found = []
  /** @type {{ toc: TocField | null, parent: any, code: string, done: boolean }[]} */
  const stack = []
  // פסקה שנקראה לכמה חלקים (מעבר עמוד, תמונה): כולה אצל החלק הראשון, והשאר נכללים איתו
  /** @type {{ ids: string[], toc: TocField } | null} */
  let parted = null
  doc.descendants((node, pos, parent) => {
    const whole = pkg.parted?.[node.attrs.id]
    if (parted?.ids.includes(node.attrs.id)) parted.toc.to = pos + node.nodeSize
    if (!node.isTextblock && !whole) return !node.isLeaf
    const xml = pkg.orig[node.attrs.id]?.[1] || whole?.xml || ''
    for (const s of stack) {
      s.toc?.xmls.push(xml)
      s.toc?.paras.push({ pos, node })
      if (s.toc && whole) s.toc.whole = false
    }
    if (!/fldChar/.test(xml)) return false
    for (const [part, kind, text] of xml.matchAll(
      /<w:fldChar\b[^>]*w:fldCharType="(\w+)"|<w:instrText\b[^>]*>([^<]*)<|<w:tab\/>/g
    )) {
      const top = stack.at(-1)
      if (kind === 'begin') stack.push({ toc: null, parent, code: '', done: false })
      else if (!top) continue
      else if (kind === 'separate') {
        top.done = true
        if (code.test(top.code) && !stack.some(s => s.toc))
          top.toc = {
            from: pos,
            to: 0,
            instr: unescape(top.code),
            xmls: [xml],
            paras: [{ pos, node }],
            whole: !whole
          }
      } else if (kind === 'end') {
        stack.pop()
        if (top.toc && top.parent === parent) {
          const toc = { ...top.toc, xmls: [...top.toc.xmls], paras: [...top.toc.paras], to: pos + node.nodeSize }
          found.push(toc)
          if (whole) parted = { ids: whole.ids, toc }
        }
      } else if (!top.done) top.code += part === '<w:tab/>' ? '\t' : text || ''
    }
    return false
  })
  return found
}
const unescape = text =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')

const isText = el => ['t', 'tab', 'br', 'drawing', 'pict', 'object', 'footnoteReference'].includes(el.localName)
const hasContent = nodes => nodes.some(n => isText(n) || [...n.getElementsByTagNameNS('*', '*')].some(isText))

/** העיצוב של שורה קיימת @param {Element} p @returns {Look | null} */
function lookOf(p) {
  const runs = all(p, 'r').filter(r => kids(r, 't').length),
    rpr = r => (r && kids(r, 'rPr')[0] ? out(kids(r, 'rPr')[0]) : '')
  if (!runs.length) return null
  const pPr = kids(p, 'pPr')[0]?.cloneNode(true)
  for (const name of ['sectPr', 'pPrChange', 'pageBreakBefore'])
    for (const el of pPr ? kids(pPr, name) : []) el.remove()
  return { ppr: pPr ? out(pPr) : '', text: rpr(runs[0]), page: rpr(runs.at(-1)) }
}

/** הרמה של שורה לפי שם הסגנון שלה @param {string} name */
const tocLevel = name => +(/^toc (\d)$/.exec(name)?.[1] || (name === 'table of figures' ? 1 : -1))

/** מפרק תוכן עניינים קיים. null – מבנה שאי אפשר להחליף בלי לאבד משהו
 * @param {TocField} toc @param {string} root @param {Map<string, Style>} styles
 * @param {{ code: RegExp, level: (name: string) => number }} [kind] שדה אחר של שורות @returns {TocParts | null} */
export function takeApart(toc, root, styles, { code, level: levelOf } = { code: TOC, level: tocLevel }) {
  const parsed = parseObject(toc.xmls.join(''), root)
  const paras = parsed && [...parsed.children]
  if (!paras?.length || paras.some(p => !is(p, 'p'))) return null
  const [first] = paras,
    last = /** @type {Element} */ (paras.at(-1))
  // השורה הראשונה: עד "separate" של השדה עצמו
  const open = /** @type {Element[]} */ ([]),
    before = /** @type {Element[]} */ ([])
  let depth = 0,
    started = false,
    closed = false,
    start = false,
    /** @type {Element | undefined} */
    begin
  for (const el of [...first.children].filter(c => !is(c, 'pPr'))) {
    const chars = is(el, 'r') ? kids(el, 'fldChar').map(c => attr(c, 'fldCharType')) : []
    if (!is(el, 'r') && all(el, 'fldChar').length) return null
    if (!started && chars.includes('begin') && code.test(codeAfter(first, el))) {
      started = true
      begin = kids(el, 'fldChar').find(c => attr(c, 'fldCharType') === 'begin')
    }
    ;(started ? open : before).push(el)
    if (!started) continue
    for (const c of chars) {
      if (c === 'begin') depth++
      else if (c === 'end') depth--
      else if (c === 'separate' && depth === 1) closed = true
      if (closed) break
    }
    if (!closed) continue
    // מה שאחרי "separate" באותה ריצה הוא כבר תוכן
    const sep = kids(el, 'fldChar').find(c => attr(c, 'fldCharType') === 'separate'),
      inside = [...el.children],
      rest = [...first.children]
    start =
      first !== last &&
      !hasContent([
        ...inside.slice(inside.indexOf(/** @type {Element} */ (sep)) + 1),
        ...rest.slice(rest.indexOf(el) + 1)
      ])
    while (sep?.nextSibling) sep.nextSibling.remove()
    break
  }
  if (!closed) return null
  // השורה האחרונה: הסוף של השדה ומה שאחריו
  const endRun = closes()?.parentElement
  if (endRun?.parentElement !== last) return null
  const siblings = [...last.children],
    at = siblings.indexOf(endRun),
    after = siblings.slice(at + 1)
  // שדה שלם שעומד אחרי תוכן העניינים נשאר. שדה שנמשך לפסקה הבאה אי אפשר להפריד
  const count = type => after.flatMap(el => all(el, 'fldChar')).filter(c => attr(c, 'fldCharType') === type).length
  if (count('begin') !== count('end')) return null
  const end = last !== first && !hasContent(siblings.slice(0, at).filter(c => !is(c, 'pPr')))
  for (const el of [...endRun.children])
    if (!is(el, 'rPr') && !(is(el, 'fldChar') && attr(el, 'fldCharType') === 'end')) el.remove()
  if ([...before, ...after].some(el => /r:(?:id|embed|link)="/.test(out(el)))) return null
  /** @type {Map<number, Look>} */
  const looks = new Map()
  for (const p of end ? paras.slice(0, -1) : paras) {
    const name = styles.get(attr(kids(kids(p, 'pPr')[0] || p, 'pStyle')[0], 'val'))?.name || '',
      level = levelOf(name),
      look = level >= 0 && name && !looks.has(level) ? lookOf(p) : null
    if (look) looks.set(level, look)
  }
  /** הסוף של השדה עצמו, ולא של שדה שבתוכו או אחריו */
  function closes() {
    const chars = paras.flatMap(p => all(p, 'fldChar'))
    let open = 0
    for (const c of chars.slice(chars.indexOf(/** @type {Element} */ (begin)))) {
      if (attr(c, 'fldCharType') === 'begin') open++
      else if (attr(c, 'fldCharType') === 'end' && !--open) return c
    }
  }
  const text = list => list.map(out).join('')
  return {
    head: text(open),
    before: text(before),
    tail: text([endRun]),
    after: text(after),
    looks,
    start,
    end
  }
}
/** הקוד של השדה שמתחיל ב־run @param {Element} p @param {Element} run */
function codeAfter(p, run) {
  let code = ''
  for (let el = /** @type {Element | null} */ (run); el; el = el.nextElementSibling) {
    for (const c of el.children) {
      if (is(c, 'instrText')) code += c.textContent
      if (is(c, 'fldChar') && attr(c, 'fldCharType') === 'separate') return code
    }
    if (code.trim().length > 6) return code
  }
  return code
}

/** הסימניות ששורות תוכן העניינים מפנות אליהן ועוד אינן בקובץ @param {PMNode} doc @param {any} pkg @returns {Set<string>} */
export function tocAnchors(doc, pkg) {
  /** @type {Set<string>} */
  const found = new Set()
  doc.descendants(node => {
    if (!node.isTextblock) return !node.isLeaf
    const xml = pkg.orig?.[node.attrs.id]?.[1] || pkg.parted?.[node.attrs.id]?.xml || ''
    if (/w:anchor="_Ref| PAGEREF _Ref/.test(xml))
      for (const [, a, b] of xml.matchAll(/w:anchor="(_Ref[^"]*)"| PAGEREF (_Ref\w*)/g)) found.add(a || b)
    return false
  })
  return found
}

const field = (type, rpr = '') => `<w:r>${rpr}<w:fldChar w:fldCharType="${type}"/></w:r>`
/** @param {string} instr */
export const tocHead = instr =>
  field('begin') + `<w:r><w:instrText xml:space="preserve">${X(instr)}</w:instrText></w:r>` + field('separate')
export const TOC_END = field('end')
/** מחליף את הקוד של השדה, והעיצוב שלו נשאר @param {string} head @param {string} instr */
export function withInstr(head, instr) {
  let done = false
  return head.replace(/<w:tab\/>/g, '').replace(/(<w:instrText\b[^>]*>)[^<]*(?=<)/g, (_, open) => {
    const own = done ? '' : X(instr)
    done = true
    return open.replace(/ xml:space="[^"]*"/, '').replace('>', ' xml:space="preserve">') + own
  })
}

const run = (text, rpr) => `<w:r>${rpr}<w:t xml:space="preserve">${X(text)}</w:t></w:r>`
const TABS = /<w:tabs>([\s\S]*?)<\/w:tabs>/
// הסדר שבו Word מצפה למאפייני הפסקה: לפני הטאבים
const BEFORE_TABS =
  /^<w:pPr>(?:<w:(?:pStyle|keepNext|keepLines|pageBreakBefore|framePr|widowControl|numPr|suppressLineNumbers|pBdr|shd)\b(?:[^>]*\/>|[^>]*>[\s\S]*?<\/w:(?:framePr|numPr|pBdr)>))*/

/** @param {string} ppr @param {string} tabs */
function setTabs(ppr, tabs) {
  const bare = (ppr || '<w:pPr></w:pPr>').replace(TABS, '').replace(/^<w:pPr\/>/, '<w:pPr></w:pPr>')
  if (!tabs) return bare
  const at = BEFORE_TABS.exec(bare)?.[0].length || '<w:pPr>'.length
  return bare.slice(0, at) + `<w:tabs>${tabs}</w:tabs>` + bare.slice(at)
}

/** הצורה של כל רמה: כמו בשורות שהיו, ורמה חדשה – לפי הסגנון שלה שבקובץ
 * @param {Map<number, Look>} looks @param {Map<string, Style>} styles
 * @param {{ width: number, rtl: boolean, leader?: string | null, figures?: boolean }} set */
export function rowLook(looks, styles, { width, rtl, leader, figures = false }) {
  const idOf = name => [...styles].find(([, s]) => s.name === name)?.[0]
  const isEnd = tab => /w:val="(?:right|end)"/.test(tab),
    tabsIn = ppr => /** @type {string[]} */ (TABS.exec(ppr)?.[1].match(/<w:tab\b[^>]*>/g) || [])
  const known = [...looks.values()][0],
    usual = tabsIn(known?.ppr || '').find(isEnd)
  return /** @type {(entry: Entry) => Look} */ (
    ({ level, number }) => {
      const own = looks.get(level),
        style = idOf(figures ? 'table of figures' : 'toc ' + level)
      let ppr =
        own?.ppr ||
        `<w:pPr>${style ? `<w:pStyle w:val="${X(style)}"/>` : ''}${rtl ? '<w:bidi/>' : ''}${style || level < 2 ? '' : `<w:ind w:left="${(level - 1) * 220}"/>`}</w:pPr>`
      let tabs = tabsIn(ppr)
      if (!own || (leader && !tabs.some(isEnd)))
        tabs = [...tabs, usual || `<w:tab w:val="right" w:leader="dot" w:pos="${width}"/>`]
      if (leader)
        tabs = tabs.map(t =>
          isEnd(t) ? t.replace(/ w:leader="[^"]*"/, '').replace(/\s*\/>$/, ` w:leader="${leader}"/>`) : t
        )
      // הטאב שבין המספר לטקסט
      const left = tabs.filter(t => !isEnd(t))
      if (!number) tabs = tabs.filter(isEnd)
      else if (!left.length && tabs.length)
        tabs = [
          `<w:tab w:val="left" w:pos="${(level - 1) * 220 + 440 + Math.max(0, number.length - 2) * 110}"/>`,
          ...tabs
        ]
      return { ppr: setTabs(ppr, tabs.join('')), text: (own || known)?.text || '', page: (own || known)?.page || '' }
    }
  )
}

/** שורות תוכן העניינים
 * @param {Entry[]} entries @param {string[]} pages המספר של כל שורה; ריק – בלי מספר @param {(e: Entry) => Look} look
 * @param {{ head: string, before: string, tail: string, after: string, end: boolean }} parts
 * @param {{ link: boolean, mark: (e: Entry) => string }} set */
export function tocXml(entries, pages, look, { head, before, tail, after, end }, { link, mark }) {
  const rows = entries.map((e, i) => {
    const { ppr, text, page } = look(e),
      to = X(mark(e)),
      number = e.number ? run(e.number, text) + `<w:r>${page}<w:tab/></w:r>` : '',
      ref =
        pages[i] === ''
          ? ''
          : `<w:r>${page}<w:tab/></w:r>${field('begin', page)}<w:r>${page}<w:instrText xml:space="preserve"> PAGEREF ${to} \\h </w:instrText></w:r>${field('separate', page)}${run(pages[i], page)}${field('end', page)}`,
      body = number + run(e.text, text) + ref
    return { ppr, body: link ? `<w:hyperlink w:anchor="${to}" w:history="1">${body}</w:hyperlink>` : body }
  })
  return rows
    .map(({ ppr, body }, i) => {
      const last = i === rows.length - 1 && !end
      return `<w:p>${ppr}${i ? '' : before + head}${body}${last ? tail + after : ''}</w:p>`
    })
    .join('')
}

/** מה שנשאר במסמך אחרי שמסירים את תוכן העניינים: מה שעמד באותן פסקאות לפניו ואחריו
 * @param {Pick<TocParts, 'before' | 'after'>} parts */
export function restOf({ before, after }) {
  const text = before + after
  if (!/<w:(?:t|tab|br|drawing|pict|object|footnoteReference|fldChar)\b/.test(text)) return ''
  return `<w:p>${text}</w:p>`
}
