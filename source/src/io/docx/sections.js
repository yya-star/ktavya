// @ts-check
// מקטעים ב־Word → מעברי מקטע של רושם (doc/sections.js).
// כל w:sectPr מסיים מקטע; ברושם מעבר מקטע נושא את מאפייני המקטע שאחריו. הדף של החיבור הוא של המקטע האחרון, ובקובץ
// שיצא מרושם – מה שרושם שמר בו; מקטע מקבל רק את מה ששונה ממנו.
import { schema } from '../../doc/schema.js'
import { ownPage } from '../../doc/sections.js'
import { newId } from '../../util.js'
import { TITLE_EDGE } from '../export/docxtitle.js'
import { attr, child, word } from './parts.js'
import { twips, twipsToMm } from '../ooxml.js'

/** @param {any} main @param {any} counts @param {{ saved?: any, mirror?: boolean, titles?: any }} [doc] saved – layout.page
 * שרושם שמר; titles – דפי השער (titles.js) */
export function sectionReader(main, counts, { saved = null, mirror = false, titles = null } = {}) {
  /** @type {any[]} */
  const allSects = main
    ? Array.from(main.getElementsByTagNameNS(main.namespaceURI, 'sectPr')).filter(
        s => !word(s.parentNode, 'sectPrChange') // גרסה קודמת של מקטע, ממעקב שינויים
      )
    : []
  const last = allSects.at(-1),
    lastSide = side => +attr(child(last, 'pgMar'), side) || 0,
    near = (side, mm) => Math.abs(lastSide(side) - twips(mm)) <= 1,
    // גרסאות ישנות של רושם כתבו את הצד הפנימי מימין גם בשוליים מראה. בלי זה השוליים בקבצים שלהן מתחלפים
    oldSides = !!saved && saved.inner !== saved.outer && near('right', saved.inner) && near('left', saved.outer),
    swapped = !!saved && mirror && !oldSides,
    // הצד הפנימי: מימין, ובשוליים מראה – משמאל, כמו ב־pageGeometry
    sides = /** @type {[string, string][]} */ ([
      ['top', 'top'],
      ['bottom', 'bottom'],
      ['inner', swapped ? 'left' : 'right'],
      ['outer', swapped ? 'right' : 'left']
    ])
  // מה שיש בחיבור עצמו, ביחידות של Word
  const base = k => {
    if (saved) return saved[k] == null ? null : twips(saved[k])
    if (k === 'w' || k === 'h') return +attr(child(last, 'pgSz'), k) || null
    return attr(child(last, 'pgMar'), sides.find(([own]) => own === k)?.[1])
  }
  const differs = (k, v) => v != null && (base(k) == null || Math.abs(+v - +(base(k) || 0)) > 1)
  /** @type {any[]} מה שקוראים הכותרות ומספרי העמודים, לכל מקטע (headers.js) */
  let more = []

  function sectAttrs(sp) {
    const type = attr(child(sp, 'type'), 'val') || 'nextPage',
      c = child(sp, 'cols'),
      m = child(sp, 'pgMar'),
      size = child(sp, 'pgSz')
    /** @type {Record<string, any>} */
    const a = {
      start: { oddPage: 'odd', evenPage: 'even', continuous: 'continuous', nextColumn: 'continuous' }[type] || 'page'
    }
    const n = +attr(c, 'num') || 1
    a.cols = Math.min(6, n)
    if (attr(c, 'space')) a.colGap = twipsToMm(attr(c, 'space'))
    if (n > 1 && /^(1|true|on)$/.test(attr(c, 'sep') || '')) a.colRule = true // קו בין הטורים
    for (const [k, w] of sides) if (differs(k, attr(m, w))) a[k] = twipsToMm(attr(m, w))
    // בשער השוליים הם גם של המסגרת, והטורים לא כתובים: מה שהיה במקטע שלו שמור בקובץ
    const kept = titles?.sectOf(sp)
    if (kept) Object.assign(a, { top: null, bottom: null, inner: null, outer: null, colRule: null }, kept)
    const w = attr(size, 'w'),
      h = attr(size, 'h')
    if (w && h && (differs('w', w) || differs('h', h)) && +w > 2200 && +h > 2200)
      Object.assign(a, { w: twipsToMm(w), h: twipsToMm(h) })
    return a
  }
  // סימניות נסתרות של רושם בפסקה שבה ה־sectPr: _ktcols = סוף מקטע של סגנון עם טורים, _ktcolb = סוף קטע של הגוף לפני סגנון או איזון בסוף
  const marks = sp => {
    let p = sp?.parentNode
    while (p && !word(p, 'p')) p = p.parentNode
    return p
      ? Array.from(p.getElementsByTagNameNS(p.namespaceURI, 'bookmarkStart')).map(b => attr(b, 'name') || '')
      : []
  }
  const isKt = sp => marks(sp).some(n => n.startsWith('_ktcol') || n.startsWith(TITLE_EDGE))
  // שער שהמקטע שלו נמשך אחריו
  const isInside = sp => !!titles?.sectOf(sp) && marks(sp).some(n => n.startsWith(TITLE_EDGE))
  const isStyle = sp => marks(sp).some(n => n.startsWith('_ktcols'))
  // גם מקטע "רציף" מתחיל ב־Word בעמוד חדש, כשהדף שלו בגודל או בכיוון אחר
  const resized = i =>
    i > 0 &&
    ['w', 'h'].some(k => {
      const [was, now] = [i - 1, i].map(n => +attr(child(allSects[n], 'pgSz'), k) || 0)
      return was && now && Math.abs(now - was) > 20
    })
  // מאפייני המקטע שמתחיל אחרי allSects[i-1]: התחלה מ־allSects[i], והשאר מהקטע הראשון שאינו של סגנון
  function bodyAttrs(i) {
    let j = i
    while (j < allSects.length - 1 && (isStyle(allSects[j]) || isInside(allSects[j]))) j++
    const start = resized(i) ? 'page' : sectAttrs(allSects[i]).start,
      a = { ...sectAttrs(allSects[j]), start }
    return start === 'continuous'
      ? { ...a, w: null, h: null }
      : { ...a, ...(j > i ? { hf: more[j]?.hf, pnHide: more[j]?.pnHide, pnFmt: more[j]?.pnFmt } : {}), ...more[i] }
  }
  function sectionAfter(sp, para) {
    const i = allSects.indexOf(sp)
    if (i < 0 || i + 1 >= allSects.length) return null
    // מקטע שרושם יצר בשביל סגנון עם טורים – לא נהפך למעבר מקטע (הטורים חוזרים מהסגנון)
    if (isKt(sp)) return null
    counts.sections = (counts.sections || 0) + 1
    return schema.nodes.section_break.create({ id: newId(), ...bodyAttrs(i + 1) })
  }
  // המקטע הראשון בטורים או בדף משלו – מעבר מקטע בתחילת החיבור (או null)
  function firstBreak() {
    if (!allSects.length) return null
    const fa = bodyAttrs(0)
    if (fa.cols > 1 || ownPage({ ...fa, start: 'page' }))
      return schema.nodes.section_break.create({ id: newId(), ...fa, start: 'page' })
    return null
  }
  return {
    allSects,
    sectAttrs,
    sectionAfter,
    firstBreak,
    /** @param {any[]} attrs */
    setMore(attrs) {
      more = attrs
    }
  }
}
