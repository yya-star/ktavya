// @ts-check
// מה שהטקסט המועתק מצביע עליו בחיבור שלו: מקורות של ציטוטים, גוף של הערות מגיה וסגנונות פסקה שהמשתמש יצר. בחיבור אחר
// הם עוברים איתו (בהדבקה, בטקסט מקובץ ובאיחוד מסמכים), ובלי זה הציטוט היה מוצג כ"מקור חסר", הסימון של ההערה היה
// נשאר בלי הערה, והפסקה הייתה מאבדת את המראה שלה.
import { commentsOf } from '../doc/comments.js'
import { adoptStyle, isOwnStyle, styleNamed } from '../doc/stylebook.js'

/** @typedef {{ sources?: any[], comments?: any[], book?: any }} Carried book – הסגנונות, עם מה ש־stylebook.js קורא מהחיבור */

/** @param {any} meta החיבור שממנו מעתיקים @returns {Carried} */
export const carried = meta => ({
  sources: structuredClone(meta.settings.sources || []),
  comments: structuredClone(commentsOf(meta)),
  book: {
    styles: structuredClone({ para: meta.styles.para, heading: meta.styles.heading }),
    word: !!meta.word,
    settings: { defaultStyle: meta.settings.defaultStyle }
  }
})

/** @param {any[] | undefined} from @param {any[]} have @param {Set<string>} ids */
const missing = (from, have, ids) => (from || []).filter(x => ids.has(x.id) && !have.some(h => h.id === x.id))

/** מוסיף לחיבור היעד את המקורות וההערות שחסרים בו. מחזיר אם נוסף משהו
 * @param {{ descendants: (f: (n: any) => void) => void }} content @param {any} meta @param {Carried | null | undefined} from */
export function carryOver(content, meta, from) {
  const cited = new Set(),
    noted = new Set()
  content.descendants(n => {
    if (n.type.name === 'cite') cited.add(n.attrs.src)
    for (const m of n.marks) if (m.type.name === 'comment') noted.add(m.attrs.id)
  })
  const sources = missing(from?.sources, meta.settings.sources || [], cited),
    // הערות של מסמך Word הן של הקובץ
    comments = meta.word ? [] : missing(from?.comments, commentsOf(meta), noted)
  if (sources.length) meta.settings.sources = [...(meta.settings.sources || []), ...structuredClone(sources)]
  if (comments.length) meta.settings.comments = [...commentsOf(meta), ...structuredClone(comments)]
  return !!(sources.length || comments.length)
}

/** סגנונות פסקה שהמשתמש יצר ואין אותם ביעד: המזהה בקטע ← המזהה ביעד. סגנון באותו שם – זה שכבר קיים
 * @param {{ descendants: (f: (n: any) => void) => void }} content @param {any} meta @param {any} book מ־carried */
export function carryStyles(content, meta, book) {
  /** @type {Map<string, string>} */
  const map = new Map()
  content.descendants(n => {
    const id = n.attrs.style
    if (!id || map.has(id) || !book || Object.hasOwn(meta.styles.para, id) || !isOwnStyle(book, id)) return
    const name = book.styles.para[id].name || id
    map.set(id, styleNamed(meta, name) || adoptStyle(meta, book, id, name))
  })
  return map
}
