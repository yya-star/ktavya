// @ts-check
// מקטעים ב־Word → מעברי מקטע של כתביא (doc/sections.js).
// כל w:sectPr מסיים מקטע; בכתביא מעבר מקטע נושא את מאפייני המקטע שאחריו.
import { schema } from '../../doc/schema.js'
import { newId } from '../../util.js'
import { attr, child, word } from './parts.js'

export function sectionReader(main, counts) {
  const allSects = main ? Array.from(main.getElementsByTagNameNS(main.namespaceURI, 'sectPr')) : []
  const twMM = v => Math.round((+v / 1440) * 25.4 * 10) / 10
  const lastMar = child(allSects.at(-1), 'pgMar')
  function sectAttrs(sp) {
    const type = attr(child(sp, 'type'), 'val') || 'nextPage',
      c = child(sp, 'cols'),
      m = child(sp, 'pgMar')
    const a = {
      start: { oddPage: 'odd', evenPage: 'even', continuous: 'continuous', nextColumn: 'continuous' }[type] || 'page'
    }
    const n = +attr(c, 'num') || 1
    a.cols = Math.min(6, n)
    if (attr(c, 'space')) a.colGap = twMM(attr(c, 'space'))
    if (n > 1 && /^(1|true|on)$/.test(attr(c, 'sep') || '')) a.colRule = true // קו בין הטורים
    for (const [k, w] of [
      ['top', 'top'],
      ['bottom', 'bottom'],
      ['inner', 'right'],
      ['outer', 'left']
    ]) {
      const v = attr(m, w),
        base = attr(lastMar, w)
      if (v != null && v !== base) a[k] = twMM(v)
    }
    return a
  }
  // סימניות נסתרות של כתביא בפסקה שבה ה־sectPr: _ktcols = סוף מקטע של סגנון עם טורים, _ktcolb = סוף קטע של הגוף לפני סגנון או איזון בסוף
  const marks = sp => {
    let p = sp?.parentNode
    while (p && !word(p, 'p')) p = p.parentNode
    return p
      ? Array.from(p.getElementsByTagNameNS(p.namespaceURI, 'bookmarkStart')).map(b => attr(b, 'name') || '')
      : []
  }
  const isKt = sp => marks(sp).some(n => n.startsWith('_ktcol'))
  const isStyle = sp => marks(sp).some(n => n.startsWith('_ktcols'))
  // מאפייני המקטע שמתחיל אחרי allSects[i-1]: התחלה מ־allSects[i], והשאר מהקטע הראשון שאינו של סגנון
  function bodyAttrs(i) {
    let j = i
    while (j < allSects.length - 1 && isStyle(allSects[j])) j++
    return j === i ? sectAttrs(allSects[i]) : { ...sectAttrs(allSects[j]), start: sectAttrs(allSects[i]).start }
  }
  function sectionAfter(sp, para) {
    const i = allSects.indexOf(sp)
    if (i < 0 || i + 1 >= allSects.length) return null
    // מקטע שכתביא יצרה בשביל סגנון עם טורים – לא נהפך למעבר מקטע (הטורים חוזרים מהסגנון)
    if (isKt(sp)) return null
    counts.sections = (counts.sections || 0) + 1
    return schema.nodes.section_break.create({ id: newId(), ...bodyAttrs(i + 1) })
  }
  // המקטע הראשון בטורים או בשוליים משלו – מעבר מקטע בתחילת החיבור (או null)
  function firstBreak() {
    if (!allSects.length) return null
    const fa = bodyAttrs(0)
    if (fa.cols > 1 || ['top', 'bottom', 'inner', 'outer'].some(k => fa[k] != null))
      return schema.nodes.section_break.create({ id: newId(), ...fa, start: 'page' })
    return null
  }
  return { allSects, sectAttrs, sectionAfter, firstBreak }
}
