// @ts-check
// הרווח בין טורי ההערות: כשלהערות אותו מספר טורים כמו לגוף – אותו רווח, אלא אם הסנכרון כבוי בחיבור.
// settings.noteGapSync: true – מסונכרן; false – כבוי; חסר – חיבור מלפני הסנכרון: מסונכרן, ובפתיחה מוצעת החזרה למצב
// הקודם (ui/shell/gapbar.js). settings.noteColGap – הרווח כשהסנכרון כבוי, במ״מ; חסר – ברירת המחדל של התצוגה
import { applySection, bookColsFor } from './sections.js'
import { groupsOf } from './notegroups.js'
import { noteColsOf } from './model.js'

export const BOOK_NOTE_GAP = 4 // מ״מ, בעימוד הספר ובעימוד הבסיסי
export const PRINT_NOTE_GAP = 6 // בפריסת הדפסה
const WIDE = new Set(['title_page', 'page_break', 'section_break', 'column_break', 'heading', 'toc', 'index_block'])

/** הבחירה של תבנית (layout.body) קודמת, עד שבוחרים אחרת בחיבור @param {any} meta */
export const gapSynced = meta => (meta.layout.body.noteGapSync ?? meta.settings?.noteGapSync) !== false
/** הרווח שנקבע להערות לחוד, במ״מ, או null @param {any} meta @returns {number | null} */
export const ownNoteGap = meta => +(meta.layout.body.noteColGap ?? meta.settings?.noteColGap) || null

/** הטורים של רוב הגוף, והרווח שביניהם במ״מ. כותרות לא נספרות, כי הן יכולות לעמוד מעל הטורים
 * @param {import('prosemirror-model').Node} doc @param {any} meta
 * @param {{ from?: number, to?: number, colsOf?: typeof bookColsFor }} [o] from, to – רק הבלוקים האלה
 * @returns {{ cols: number, gap: number }} */
export function bodyColumns(doc, meta, { from = 0, to = Infinity, colsOf = bookColsFor } = {}) {
  /** @type {Map<string, { cols: number, gap: number, size: number }>} */
  const found = new Map()
  let page = meta, // ההגדרות של המקטע
    /** @type {any} */ cont = null // מקטע רציף
  const last = Math.min(to, doc.childCount)
  const gapNow = () => +(cont?.colGap ?? page.layout.body.colGap) || BOOK_NOTE_GAP
  for (let i = 0; i < last; i++) {
    const block = doc.child(i)
    if (block.type.name === 'section_break') {
      const flows = block.attrs.start === 'continuous'
      cont = flows ? block.attrs : null
      if (!flows) page = applySection(meta, block.attrs)
    }
    if (i < from || WIDE.has(block.type.name)) continue
    const cols = colsOf(page, block, cont?.cols ?? null),
      gap = gapNow(),
      key = cols + '|' + gap,
      sum = found.get(key) || { cols, gap, size: 0 }
    sum.size += block.nodeSize
    found.set(key, sum)
  }
  const [most] = [...found.values()].sort((a, b) => b.size - a.size)
  return most || { cols: page.layout.body.columns || 1, gap: gapNow() }
}

/** הרווח בין טורי ההערות, לפי מספר הטורים שלהן: מ״מ, או null – ברירת המחדל של התצוגה
 * @param {import('prosemirror-model').Node} doc @param {any} meta @param {Parameters<typeof bodyColumns>[2]} [o]
 * @returns {(cols: number) => number | null} */
export function noteGaps(doc, meta, o) {
  if (!gapSynced(meta)) return cols => (cols > 1 ? ownNoteGap(meta) : null)
  const body = bodyColumns(doc, meta, o)
  return cols => (cols > 1 && cols === body.cols ? body.gap : null)
}

/** ההערות בתחתית עומדות בטורים לפי המדור. במשנה ברורה, בלי סידור בקבוצות, הן זוג ולא טורים @param {any} L */
export const notesInCols = L => L.template !== 'mb' || !!groupsOf(L)

/** האם הסנכרון משנה חיבור שנשמר לפניו, במה שרואים בו עכשיו @param {import('prosemirror-model').Node} doc @param {any} meta
 * @param {{ print: boolean, basic: boolean, colsOf: typeof bookColsFor }} view */
export function syncMoves(doc, meta, { print, basic, colsOf }) {
  if (meta.word || meta.leaflet || meta.settings?.noteGapSync !== undefined || !gapSynced(meta)) return false
  const used = new Set()
  doc.descendants(n => {
    if (n.type.name === 'note') used.add(n.attrs.sys)
  })
  const systems = meta.systems.filter(s => used.has(s.id))
  const moved = (gaps, was, counts) => counts.some(c => (gaps(c) ?? was) !== was)
  if (print) {
    const gaps = noteGaps(doc, meta, { colsOf }),
      counts = systems.map(s => noteColsOf(meta, s))
    if (moved(gaps, PRINT_NOTE_GAP, counts) || (basic && moved(gaps, BOOK_NOTE_GAP, counts))) return true
    if (basic) return false
  }
  if (!notesInCols(meta.layout)) return false
  const sections = meta.layout.sections.filter(
    s => s.position === 'bottom' && !s.colGap && s.systems?.some(id => used.has(id))
  )
  return moved(
    noteGaps(doc, meta),
    BOOK_NOTE_GAP,
    sections.map(s => Math.min(3, +s.columns || 1))
  )
}
