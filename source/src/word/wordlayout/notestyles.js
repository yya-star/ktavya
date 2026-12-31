// @ts-check
// הסגנון של כל הערה במסמך Word פתוח. בעורך כל הערות השוליים הן מערכת אחת, והסגנון נקרא מהקובץ המקורי שנשמר עם הלשונית
import { zipParts } from '../../io/docx/parts.js'
import { LAYOUT_NS } from './record.js'

const REF = /<\w+:(foot|end)noteReference\b[^>]*?\b\w+:id="(-?\d+)"/
const RUN_STYLE = /<\w+:rStyle\b[^>]*?\b\w+:val="([^"]*)"/
const OWN = /^(?:כתביא|רושם)\s*[–-]\s*(.+?)(?:\s*[–-]\s*ציון)?$/

const attr = (el, name) => (el && [...el.attributes].find(a => a.localName === name)?.value) || ''
const child = (el, name) => el && [...el.children].find(c => c.localName === name)
const styleOf = p => attr(child(child(p, 'pPr'), 'pStyle'), 'val')

/** השם שמוצג: "רושם – …" ו"כתביא – …" בלי הקידומת @param {string} name */
export const shownName = name => OWN.exec(name.trim())?.[1].trim() || name.trim()

/** @typedef {{ name: string, color: string }} NoteStyle name – השם המלא בקובץ */
/** @typedef {{ styles: Map<string, string>, known: Map<string, NoteStyle>, own: string[], record: string, pageSizes: number, heads: boolean }} WordFacts
 * styles – מזהה הערה ← שם הסגנון שלה. הערה בסגנון הרגיל של Word, והערת סיום, אינן ברשימה; known – כל שם כזה;
 * own – הסגנונות "רושם – …" לפי הסדר בקובץ, גם בלי הערות; record – רשומת העימוד (record.js), או ריק;
 * pageSizes – כמה גדלים שונים של דף יש במקטעים; heads – יש בקובץ כותרת עליונה או תחתונה */

const NONE = { styles: new Map(), known: new Map(), own: [] }

/** @type {WeakMap<object, Promise<WordFacts>>} החבילה לא משתנה כל עוד הלשונית פתוחה */
const known = new WeakMap()

/** מה שהעימוד צריך לדעת על הקובץ, ואינו במסמך שבעורך @param {any} pkg wordPkg של הלשונית @returns {Promise<WordFacts>} */
export function wordFacts(pkg) {
  if (!pkg?.notes) return Promise.resolve({ ...NONE, record: '', pageSizes: 1, heads: false })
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
    notes = stylesOfNotes(pkg, await parts('word/footnotes.xml'), await parts('word/styles.xml'))
  return { ...notes, record: await recordIn(parts), pageSizes: Math.max(1, new Set(sizes).size), heads }
}

/** חלק פגום בקובץ אינו סיבה לא להציג את המסמך @param {any} parts */
async function recordIn(parts) {
  for (const name of parts.names().filter(n => /^customXml\/item\d+\.xml$/i.test(n))) {
    const root = await parts(name).catch(() => null)
    if (root?.namespaceURI === LAYOUT_NS && root.localName === 'layout') return root.textContent || ''
  }
  return ''
}

/** @param {any} pkg @param {Element | null} footnotes @param {Element | null} styles */
function stylesOfNotes(pkg, footnotes, styles) {
  /** @type {Map<string, string>} */
  const out = new Map(),
    /** @type {Map<string, NoteStyle>} */
    used = new Map(),
    /** @type {string[]} */
    own = []
  if (!footnotes || !styles) return NONE
  /** @type {Map<string, NoteStyle>} */
  const all = new Map(),
    plain = new Set(['', pkg.footText, pkg.footRef])
  for (const s of styles.children) {
    if (s.localName !== 'style') continue
    const id = attr(s, 'styleId'),
      name = attr(child(s, 'name'), 'val').trim(),
      color = attr(child(child(s, 'rPr'), 'color'), 'val')
    all.set(id, { name, color: /^[0-9a-f]{6}$/i.test(color) ? '#' + color.toLowerCase() : '' })
    if (attr(s, 'type') === 'paragraph' && /^רושם – /.test(name)) own.push(shownName(name))
    // פסקה בסגנון ברירת המחדל של המסמך היא פסקה שלא נבחר לה סגנון
    if (['1', 'true', 'on'].includes(attr(s, 'default'))) plain.add(id)
  }
  const text = new Map()
  for (const note of footnotes.children) text.set(attr(note, 'id'), styleOf(child(note, 'p')))
  for (const [id, record] of Object.entries(pkg.notes)) {
    const run = record?.[1] || '',
      ref = REF.exec(run)
    if (ref?.[1] !== 'foot') continue
    const mark = RUN_STYLE.exec(run)?.[1] || '',
      style = [text.get(ref[2]) || '', mark].find(s => !plain.has(s) && all.get(s)?.name)
    if (!style) continue
    const found = /** @type {NoteStyle} */ (all.get(style)),
      shown = shownName(found.name)
    out.set(id, shown)
    if (!used.has(shown)) used.set(shown, { name: found.name, color: found.color || all.get(mark)?.color || '' })
  }
  return { styles: out, known: used, own }
}
