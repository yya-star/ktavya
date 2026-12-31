// @ts-check
// מפרידים מקובץ שיצא מרושם (io/export/docxdivider.js): הפסקה חוזרת להיות מפריד, עם הכיתוב כמו שהוא עכשיו ב־Word
import { WRAP, lookOf } from '../../doc/dividers.js'
import { schema } from '../../doc/schema.js'
import { cleanDivider, dividerArt } from '../../ornaments/dividerart.js'
import { newId } from '../../util.js'
import { DIVIDER_ART, DIVIDER_MARK } from '../export/docxdivider.js'
import { ART_NAME } from '../export/docxshapes.js'
import { attr, word } from './parts.js'
import { paragraphChange } from './track.js'

const all = (node, name) => [...node.getElementsByTagNameNS('*', name)]
const FOREIGN = ['footnoteReference', 'endnoteReference', 'object', 'txbxContent', 'fldChar', 'fldSimple']

/** נקרא לפני titleReader, שמוחק מהגוף את הציורים של רושם @param {Element} main @param {any[]} [saved] ktMeta.dividers */
export function dividerReader(main, saved) {
  /** @type {Map<Element, any>} */
  const found = new Map()
  if (Array.isArray(saved) && saved.length)
    for (const p of all(main, 'p')) {
      if (!word(p, 'p')) continue
      const names = all(p, 'docPr').map(d => d.getAttribute('name') || ''),
        art = names.find(n => n.startsWith(DIVIDER_ART)),
        mark = all(p, 'bookmarkStart')
          .map(b => attr(b, 'name') || '')
          .find(n => n.startsWith(DIVIDER_MARK)),
        rec = saved[parseInt(art ? art.slice(DIVIDER_ART.length) : (mark || '').slice(DIVIDER_MARK.length)) - 1]
      if (!rec || typeof rec !== 'object') continue
      // מה שהוסיפו לפסקה ב־Word לא נעלם: פסקה עם תוכן נוסף נקראת כרגיל
      if (names.some(n => !n.startsWith(ART_NAME)) || FOREIGN.some(tag => all(p, tag).length)) continue
      const words = textOf(p),
        ruled = all(p, 'pBdr').length > 0,
        drawing = dividerArt(rec.kind)
      // הציור או הקו נמחקו ב־Word
      if (drawing ? !art : !words && !ruled) continue
      found.set(p, { ...rec, caption: captionOf(words, rec, !!drawing) })
    }
  /** @param {Element} p */
  return p => {
    const rec = found.get(p)
    if (!rec) return null
    const { kind, caption, color, width, scale, under } = cleanDivider(rec)
    return schema.nodes.divider.create({
      ...{ id: newId(), kind: kind || 'ornament', caption, color, width, scale, under },
      tc: paragraphChange(p)
    })
  }
}
/** הטקסט של הפסקה; שורה חדשה היא רווח */
const textOf = p =>
  all(p, 'r')
    .filter(r => word(r, 'r'))
    .flatMap(r => [...r.children])
    .map(n => (word(n, 't') || word(n, 'delText') ? n.textContent : word(n, 'br') || word(n, 'tab') ? ' ' : ''))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()

/** הכיתוב בלי העיטורים שהצורה מוסיפה סביבו; עיטור לבדו אינו כיתוב */
function captionOf(words, { kind, caption }, drawing) {
  if (drawing) return words
  const look = lookOf(kind),
    same = (a, b) => a.replace(/\s/g, '') === b.replace(/\s/g, ''),
    [a, b] = (WRAP[look[0]] || ['', '']).map(s => s.trim())
  if (!caption && same(words, look[2])) return ''
  let out = words
  if (a && out.startsWith(a)) out = out.slice(a.length)
  if (b && out.endsWith(b)) out = out.slice(0, -b.length)
  return out.trim()
}
