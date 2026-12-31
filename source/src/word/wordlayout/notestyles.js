// @ts-check
// הסגנון של כל הערה במסמך Word פתוח. בעורך כל הערות השוליים הן מערכת אחת, והסגנון נקרא מהקובץ המקורי שנשמר עם הלשונית
import { zipParts } from '../../io/docx/parts.js'

const REF = /<\w+:(foot|end)noteReference\b[^>]*?\b\w+:id="(-?\d+)"/
const RUN_STYLE = /<\w+:rStyle\b[^>]*?\b\w+:val="([^"]*)"/
const OWN = /^(?:כתביא|רושם)\s*[–-]\s*(.+?)(?:\s*[–-]\s*ציון)?$/

const attr = (el, name) => (el && [...el.attributes].find(a => a.localName === name)?.value) || ''
const child = (el, name) => el && [...el.children].find(c => c.localName === name)
const styleOf = p => attr(child(child(p, 'pPr'), 'pStyle'), 'val')

/** השם שמוצג: "רושם – …" ו"כתביא – …" בלי הקידומת @param {string} name */
export const shownName = name => OWN.exec(name.trim())?.[1].trim() || name.trim()

/** @typedef {{ styles: Map<string, string>, pageSizes: number, heads: boolean }} WordFacts
 * styles – מזהה הערה ← שם הסגנון שלה. הערה בסגנון הרגיל של Word, והערת סיום, אינן ברשימה;
 * pageSizes – כמה גדלים שונים של דף יש במקטעים; heads – יש בקובץ כותרת עליונה או תחתונה */

/** @type {WeakMap<object, Promise<WordFacts>>} החבילה לא משתנה כל עוד הלשונית פתוחה */
const known = new WeakMap()

/** מה שהעימוד צריך לדעת על הקובץ, ואינו במסמך שבעורך @param {any} pkg wordPkg של הלשונית @returns {Promise<WordFacts>} */
export function wordFacts(pkg) {
  if (!pkg?.notes) return Promise.resolve({ styles: new Map(), pageSizes: 1, heads: false })
  let found = known.get(pkg.notes)
  if (!found) known.set(pkg.notes, (found = read(pkg)))
  return found
}

/** @param {any} pkg @returns {Promise<WordFacts>} */
async function read(pkg) {
  const bytes = Uint8Array.from(atob(pkg.b64), c => c.charCodeAt(0)),
    parts = zipParts(bytes.buffer),
    main = await parts('word/document.xml'),
    sizes = [...(main?.getElementsByTagNameNS('*', 'pgSz') || [])].map(s => attr(s, 'w') + '×' + attr(s, 'h')),
    heads = parts.names().some(n => /^word\/(header|footer)\d*\.xml$/i.test(n)),
    styles = stylesOfNotes(pkg, await parts('word/footnotes.xml'), await parts('word/styles.xml'))
  return { styles, pageSizes: Math.max(1, new Set(sizes).size), heads }
}

/** @param {any} pkg @param {Element | null} footnotes @param {Element | null} styles @returns {Map<string, string>} */
function stylesOfNotes(pkg, footnotes, styles) {
  const out = new Map()
  if (!footnotes || !styles) return out
  /** @type {Map<string, string>} */
  const names = new Map(),
    plain = new Set(['', pkg.footText, pkg.footRef])
  for (const s of styles.children) {
    if (s.localName !== 'style') continue
    names.set(attr(s, 'styleId'), attr(child(s, 'name'), 'val'))
    // פסקה בסגנון ברירת המחדל של המסמך היא פסקה שלא נבחר לה סגנון
    if (['1', 'true', 'on'].includes(attr(s, 'default'))) plain.add(attr(s, 'styleId'))
  }
  const text = new Map()
  for (const note of footnotes.children) text.set(attr(note, 'id'), styleOf(child(note, 'p')))
  for (const [id, record] of Object.entries(pkg.notes)) {
    const run = record?.[1] || '',
      ref = REF.exec(run)
    if (ref?.[1] !== 'foot') continue
    const style = [text.get(ref[2]) || '', RUN_STYLE.exec(run)?.[1] || ''].find(s => !plain.has(s) && names.get(s))
    if (style) out.set(id, shownName(names.get(style) || ''))
  }
  return out
}
