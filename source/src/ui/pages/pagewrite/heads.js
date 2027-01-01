// כותרת רצה ומספר עמוד בדפי הכתיבה בפריסת הדפסה – לפי אותן הגדרות עמוד שהעימוד התורני משתמש בהן
// (layout.page: header, headerText, headerRule, pageNum, pageNumFmt, firstPage, ובכותרות מותאמות – doc/headers.js),
// כך שמה שמודפס מדפי הכתיבה תואם להגדרות "הגדרת עמוד" ולשמירה ל־Word.
import {
  customHeaders,
  headerTemplate,
  fillHeader,
  zonesOn,
  zoneKind,
  threeOf,
  fillZone
} from '../../../doc/headers.js'
import { documentFields } from '../../../doc/headerfields.js'
import { pageNumText, pageNumbers, sectionPage, variedPages } from '../../../doc/pagenumbers.js'
import { docState } from '../../../ctx/doc.js'
import { targetPages } from './refs.js'

/** המספור של דפי הכתיבה, כשהוא תלוי במקטעים או בפרקים (doc/pagenumbers.js); אחרת null */
export function writingNumbers(pages, meta, doc) {
  if (!variedPages(doc, meta)) return null
  return pageNumbers(doc, meta, {
    pageOf: targetPages(doc, pages),
    heads: docState.labelsHeads || new Map(),
    count: pages.length
  })
}

// הכותרות (רמה 1–2) בגוף, עם הטקסט כפי שהוא מוצג (כולל המספור האוטומטי)
function headingsOf(view) {
  const out = []
  view.state.doc.forEach((node, pos) => {
    if (node.type.name !== 'heading' || node.attrs.level > 2) return
    const dom = view.nodeDOM(pos)
    const hn = dom?.querySelector?.('.hnum')?.textContent?.trim()
    out.push({ pos, level: node.attrs.level, text: (hn ? hn + ' ' : '') + node.textContent })
  })
  return out
}

// עמוד שפותח מקטע, ולא סתם עמוד אחרי מעבר עמוד – כשיש לעמוד הראשון טקסט משלו
const opensSection = (doc, brk) => {
  const before = brk && doc.resolve(brk.pos).nodeBefore
  return before?.type.name === 'section_break' && before.attrs.start !== 'continuous'
}

/** העמוד k מקבל את הכותרת של "עמוד ראשון", כשהיא שונה. brk – הגבול שלפניו @param {any} P הגדרות העמוד של המקטע */
export const opensHead = (P, doc, brk, k) => k === 0 || !!(P.hfZones?.top?.first ? opensSection(doc, brk) : brk?.forced)

/** שלושה אזורים (doc/headerzones.js): לכל עמוד k – { zones: { top, bottom }, kinds, page, rule }. כל אזור הוא שלושה טקסטים
 * או null; kinds – איזו שורה זו, ו־page – הגדרות העמוד של המקטע, לעיצוב שלה */
function zoneHeads(pages, meta, view, numbers) {
  const fields = documentFields(meta)
  const heads = headingsOf(view)
  const starts = pages.map((p, k) => (k === 0 ? 0 : (pages[k - 1].brk?.pos ?? 0)))
  const cur = { 1: '', 2: '' }
  let hi = 0,
    last = ''
  return pages.map((pg, k) => {
    const from = starts[k],
      to = pg.brk ? pg.brk.pos : Infinity
    while (hi < heads.length && heads[hi].pos < from) {
      const h = heads[hi++]
      cur[h.level] = h.text
      last = h.text
      if (h.level === 1) cur[2] = ''
    }
    // כותרת שמתחילה ממש בראש העמוד – שלה; אחרת הנוכחית, ואם אין – הראשונה בעמוד
    const here = { ...cur }
    let chapter = last
    for (let j = hi; j < heads.length && heads[j].pos < to; j++) {
      const h = heads[j],
        atTop = h.pos <= from + 1
      if (atTop || !here[h.level]) here[h.level] = h.text
      if (atTop || !chapter) chapter = h.text
    }
    const P = sectionPage(meta.layout.page, numbers?.sectionOf(k)),
      brk = pages[k - 1]?.brk
    const odd = (k + (P.firstPage || 1)) % 2 === 1
    const first = opensHead(P, view.state.doc, brk, k)
    if (pg.brk?.blank) return { zones: { top: null, bottom: null }, kinds: {}, page: P, rule: false }
    const ctx = {
      ...fields,
      page: numbers ? numbers.text(k) : pageNumText(meta, k),
      pages: numbers ? numbers.total() : pageNumText(meta, pages.length - 1),
      chapter,
      h1: here[1],
      h2: here[2]
    }
    const kinds = { top: zoneKind(P, 'top', { odd, first }), bottom: zoneKind(P, 'bottom', { odd, first }) }
    const fill = part => (kinds[part] ? threeOf(P.hfZones, part, kinds[part]).map(t => fillZone(t, ctx)) : null)
    return {
      zones: { top: fill('top'), bottom: fill('bottom') },
      kinds,
      page: P,
      fields: ctx,
      rule: !!P.headerRule && !!kinds.top
    }
  })
}

/** העמודים שהם דפי שער: בלי כותרות ובלי מספר, כמו בעימוד הספר (layout/flow/pagefinish.js)
 * @param {any[]} pages @param {import('prosemirror-model').Node} doc @returns {Set<number>} */
export function titlePages(pages, doc) {
  const out = new Set()
  if (doc.children.some(n => n.type.name === 'title_page'))
    pages.forEach((_, k) => {
      const at = k ? pages[k - 1].brk?.pos : 0
      if (at != null && at < doc.content.size && doc.nodeAt(at)?.type.name === 'title_page') out.add(k)
    })
  return out
}

/** ערכי השדות בעמוד k, גם כשהכותרת היא הרגילה. null – עמוד בלי כותרות: דף שער, או עמוד ריק לפני מקטע */
export function pageFields(pages, meta, view, numbers, k) {
  if (titlePages(pages, view.state.doc).has(k)) return null
  const page = { ...meta.layout.page }
  page.hfZones ||= { top: {}, bottom: {} }
  return zoneHeads(pages, { ...meta, layout: { ...meta.layout, page } }, view, numbers)[k]?.fields || null
}

/** לכל עמוד k: { text, num, rule } או null (אין כותרת בעמוד) */
export function runningHeads(pages, meta, view, numbers = null) {
  const bare = titlePages(pages, view.state.doc),
    heads = headsOf(pages, meta, view, numbers)
  for (const k of bare)
    heads[k] = heads[k]?.zones ? { ...heads[k], zones: { top: null, bottom: null }, kinds: {}, rule: false } : null
  return heads
}
function headsOf(pages, meta, view, numbers) {
  const P = meta.layout.page,
    custom = customHeaders(P)
  if (zonesOn(P)) return zoneHeads(pages, meta, view, numbers)
  const top = !!P.pageNum?.startsWith('top')
  if (!P.header && !custom) {
    if (!top) return pages.map(() => null)
    // מספר למעלה בלי כותרת: באמצע, או בצד החיצוני
    return pages.map((pg, k) => ({
      text: '',
      num: pg.brk?.blank ? '' : (numbers?.text(k) ?? pageNumText(meta, k)),
      side: P.pageNum === 'top-outer' ? (P.mirror && (k + (P.firstPage || 1)) % 2 === 0 ? 'start' : 'end') : '',
      rule: false
    }))
  }
  const heads = headingsOf(view)
  const starts = pages.map((p, k) => (k === 0 ? 0 : (pages[k - 1].brk?.pos ?? 0)))
  let current = null,
    hi = 0
  return pages.map((pg, k) => {
    const from = starts[k],
      to = pg.brk ? pg.brk.pos : Infinity
    while (hi < heads.length && heads[hi].pos < from) current = heads[hi++].text
    const on = []
    for (let j = hi; j < heads.length && heads[j].pos < to; j++) on.push(heads[j])
    // פרק שמתחיל ממש בראש העמוד גובר על הקודם (כמו layout/flow/pagefinish.js)
    const atTop = on[0] && on[0].pos <= from + 1
    const chapter = atTop ? on[0].text : current || on[0]?.text || ''
    const odd = (k + (P.firstPage || 1)) % 2 === 1
    const first = k === 0 || pages[k - 1].brk?.forced
    let text
    if (custom) text = fillHeader(headerTemplate(P, { odd, first }), { chapter, title: meta.title })
    else if (P.headerText && !['auto', 'book', 'title'].includes(P.headerText)) text = P.headerText
    else if (P.headerText === 'title') text = meta.title
    else if (P.headerText === 'book') text = odd ? chapter || meta.title : meta.title
    else text = chapter || meta.title
    if (text == null || (custom && P.hdrFirst && first) || pg.brk?.blank) return null
    const num = top ? (numbers?.text(k) ?? pageNumText(meta, k)) : ''
    return { text: text || '', num, rule: !!P.headerRule }
  })
}

/** first – העמוד פותח את החיבור או מקטע */
export function bottomNumber(meta, k, numbers = null, first = k === 0) {
  const P = meta.layout.page
  if (zonesOn(P)) return ''
  if (!P.pageNum || !P.pageNum.startsWith('bottom')) return ''
  if (customHeaders(P) && P.hdrFirst && first) return ''
  return numbers?.text(k) ?? pageNumText(meta, k)
}
