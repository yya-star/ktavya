// @ts-check
// מספרי העמודים: הצורה של המספר, ומה המספר של כל עמוד כשיש מקטעים שמספור העמודים שלהם שונה (doc/sections.js).
// המספר של עמוד הוא מה שמוצג בכותרת, בתוכן העניינים, במפתח ובהפניות. זוגי ואי־זוגי נקבעים תמיד לפי מקום העמוד
// בחיבור, כי הם תלויים בדף עצמו. אחרי העימוד בונים pageNumbers – מאיזה עמוד מתחיל כל מקטע – ומשתמשים בו בכל המנועים
import { gematria } from '../util.js'
import { NUMBER_FMTS } from './listformat.js'

// לאפס אין ספרה רומית ואין אות
const roman = n => NUMBER_FMTS.upperRoman.f(Math.max(1, n))
// כמו ב־Word: אחרי z באים aa, bb
const letters = n => String.fromCharCode(97 + ((Math.max(1, n) - 1) % 26)).repeat(1 + Math.floor((n - 1) / 26) || 1)

/** הקוד ← השם ברשימות, המספר, והשם ב־Word (w:pgNumType). לדף הגמרא אין מקבילה ב־Word
 * @type {Record<string, { name: string, f: (n: number) => string, word: string }>} */
export const PAGE_FORMATS = {
  heb: { name: 'א, ב, ג', f: n => gematria(n), word: 'hebrew1' },
  num: { name: '1, 2, 3', f: String, word: 'decimal' },
  dash: { name: '- 1 -, - 2 -, - 3 -', f: n => `- ${n} -`, word: 'numberInDash' },
  roman: { name: 'i, ii, iii', f: n => roman(n).toLowerCase(), word: 'lowerRoman' },
  ROMAN: { name: 'I, II, III', f: roman, word: 'upperRoman' },
  abc: { name: 'a, b, c', f: letters, word: 'lowerLetter' },
  ABC: { name: 'A, B, C', f: n => letters(n).toUpperCase(), word: 'upperLetter' },
  daf: { name: 'ב. ב: ג. (דף ועמוד)', f: () => '', word: 'hebrew1' }
}
/** הקוד של שם ב־Word, או null @param {string | null | undefined} word */
export const formatOfWord = word =>
  word === 'hebrew2' ? 'heb' : Object.keys(PAGE_FORMATS).find(k => k !== 'daf' && PAGE_FORMATS[k].word === word) || null

/** קישוט למספר העמוד (רק במספר שבעמוד עצמו, לא בתוכן העניינים) @type {Record<string, [string, string]>} */
export const PAGE_NUM_ORN = {
  '': ['', ''],
  dash: ['– ', ' –'],
  dots: ['• ', ' •'],
  diamond: ['◆ ', ' ◆'],
  leaf: ['❦ ', ' ❧'],
  star: ['✶ ', ' ✶'],
  paren: ['(', ')'],
  bracket: ['[', ']'],
  tilde: ['~ ', ' ~']
}

/** @param {any} P layout.page @param {number} n @param {string} [fmt] */
function formatPage(P, n, fmt = P.pageNumFmt) {
  // דף ועמוד, כמו בגמרא: ב. ב: ג.
  if (fmt === 'daf') return gematria((P.firstDaf || 2) + ((n - 1) >> 1)) + (n % 2 ? '.' : ':')
  // בלי צורה, או צורה שהגרסה הזאת לא מכירה – אותיות, כמו תמיד
  return (Object.hasOwn(PAGE_FORMATS, fmt || '') ? PAGE_FORMATS[fmt || ''] : PAGE_FORMATS.heb).f(n)
}
/** @param {any} P @param {string} label */
function ornate(P, label) {
  const [a, b] = PAGE_NUM_ORN[P.pageNumOrn || ''] || PAGE_NUM_ORN['']
  return a + label + b
}

/** המספר של העמוד i (מ־0), כשהמספור אחיד בכל החיבור @param {any} meta @param {number} i */
export const pageLabel = (meta, i) => formatPage(meta.layout.page, i + (meta.layout.page.firstPage || 1))
/** אותו מספר עם הקישוט, כפי שהוא מוצג בעמוד @param {any} meta @param {number} i */
export const pageNumText = (meta, i) => ornate(meta.layout.page, pageLabel(meta, i))

// ---------- מקטעים ופרקים ----------
/** @typedef {{ start: string, pnFmt?: string | null, pnStart?: number | null, pnHide?: boolean | null, hf?: any }} SectionLook */
/** @typedef {{ label: (i: number) => string, text: (i: number) => string, total: () => string,
 *   sectionOf: (i: number) => SectionLook | null, opens: (i: number) => boolean }} PageNumbers */

const own = a => a && (a.pnFmt || a.pnStart != null || a.pnHide || a.hf)
const opensPage = n => n.type.name === 'section_break' && n.attrs.start !== 'continuous'
const chapterLevel = meta => Math.min(4, Math.max(0, meta.layout.page.pageNumChap | 0))

/** האם מספר העמוד או הכותרות תלויים במקטע או בפרק. כשלא – אין צורך ב־pageNumbers
 * @param {import('prosemirror-model').Node} doc @param {any} meta */
export function variedPages(doc, meta) {
  return !!chapterLevel(meta) || doc.children.some(n => opensPage(n) && own(n.attrs))
}

/** המזהים שצריך לדעת באיזה עמוד הם: הבלוק הראשון של כל מקטע, והכותרות של הפרקים
 * @param {import('prosemirror-model').Node} doc @param {any} meta @returns {{ sections: { attrs: any, ids: string[] }[], chapters: string[] }} */
function marksOf(doc, meta) {
  /** @type {{ attrs: any, ids: string[] }[]} */
  const sections = [],
    chapters = [],
    level = chapterLevel(meta)
  let open = false
  doc.forEach(n => {
    if (opensPage(n)) {
      sections.push({ attrs: n.attrs, ids: [] })
      open = true
      return
    }
    if (level && n.type.name === 'heading' && n.attrs.level === level) chapters.push(n.attrs.id)
    if (!open || /_break$/.test(n.type.name)) return
    const { ids } = /** @type {{ attrs: any, ids: string[] }} */ (sections.at(-1))
    if (n.attrs.id) ids.push(n.attrs.id)
    n.descendants(c => {
      if (c.attrs.id) ids.push(c.attrs.id)
      return !c.isTextblock
    })
    open = false
  })
  return { sections, chapters }
}
/** @param {import('prosemirror-model').Node} doc @param {any} meta @returns {Set<string>} */
export function pageMarks(doc, meta) {
  const { sections, chapters } = marksOf(doc, meta)
  return new Set([...sections.flatMap(s => s.ids), ...chapters])
}

/** @param {import('prosemirror-model').Node} doc @param {any} meta
 * @param {{ pageOf: Map<string, number>, heads?: Map<string, string>, count: number }} at העמוד (מ־0) של כל מזהה, המספור של
 *   הכותרות ומספר העמודים
 * @returns {PageNumbers | null} null כשהמספור אחיד בכל החיבור */
export function pageNumbers(doc, meta, { pageOf, heads, count }) {
  if (!variedPages(doc, meta)) return null
  const P = meta.layout.page,
    { sections, chapters } = marksOf(doc, meta)
  // מקטע ריק, או מקטע שהעמוד שלו עוד לא ידוע, לא פותח עמוד
  const starts = sections.flatMap(({ attrs, ids }) => {
    const id = ids.find(x => pageOf.has(x))
    return id == null ? [] : [{ attrs, page: pageOf.get(id) || 0 }]
  })
  /** @type {{ label: string, look: SectionLook | null, opens: boolean }[]} */
  const pages = []
  const chapter = chapterAt(chapters, pageOf, heads || new Map())
  let n = P.firstPage || 1,
    fmt = P.pageNumFmt,
    hide = false,
    /** @type {any} */ hf = null,
    k = 0
  for (let i = 0; i < count; i++, n++) {
    let opens = i === 0
    for (; k < starts.length && starts[k].page <= i; k++) {
      const a = starts[k].attrs
      fmt = a.pnFmt || P.pageNumFmt
      hide = !!a.pnHide
      hf = a.hf || hf
      if (a.pnStart != null) n = a.pnStart
      opens = true
    }
    const before = chapter(i)
    pages.push({
      label: (before ? before + (P.pageNumSep || '-') : '') + formatPage(P, n, fmt),
      look: hf || hide ? { start: 'page', hf, pnHide: hide } : null,
      opens
    })
  }
  const label = i => pages[i]?.label ?? pageLabel(meta, i)
  return {
    label,
    text: i => (pages[i]?.look?.pnHide ? '' : ornate(P, label(i))),
    total: () => pageNumText(meta, Math.max(0, count - 1)),
    sectionOf: i => pages[i]?.look || null,
    opens: i => !!pages[i]?.opens
  }
}
// הפרק של עמוד: הכותרת הראשונה שמתחילה בו, ואם אין – האחרונה שלפניו, כמו השדה STYLEREF ב־Word
function chapterAt(ids, pageOf, heads) {
  const at = ids.flatMap(id => {
    const text = (heads.get(id) || '').trim().replace(/[\s.:,)\]]+$/, '')
    return pageOf.has(id) && text ? [{ page: pageOf.get(id), text }] : []
  })
  return i => (at.find(h => h.page === i) || at.filter(h => h.page < i).pop())?.text || ''
}

/** הגדרות העמוד של עמוד במקטע: כותרות משלו גוברות על של החיבור @param {any} P layout.page @param {any} look */
export function sectionPage(P, look) {
  const { hfZones, hdrDiffOddEven, hdrFirst, headerRule } = look?.hf || {}
  if (!hfZones || typeof hfZones !== 'object') return P
  return { ...P, hfZones, hdrDiffOddEven: !!hdrDiffOddEven, hdrFirst: !!hdrFirst, headerRule: !!headerRule }
}
