// @ts-check
// מקטעים כמו ב־Word. צומת section_break פותח מקטע חדש; המאפיינים שלו חלים על המקטע שאחריו
// (המקטע הראשון – לפי הגדרות החיבור). start: page | odd | even | continuous (רציף).
// cols / colGap / top / bottom / inner / outer: null = כמו בחיבור. מידות במ״מ.
// ב־DOCX: כל מקטע נכתב כ־w:sectPr (טורים ב־w:cols, שוליים ב־w:pgMar, התחלה ב־w:type) – io/export/docx.js, io/docx/read.js.

export const SECTION_ATTRS = {
  start: 'page',
  cols: null,
  colGap: null,
  colRule: null,
  top: null,
  bottom: null,
  inner: null,
  outer: null
}
export const SECTION_STARTS = [
  ['page', 'בעמוד חדש'],
  ['odd', 'בעמוד אי־זוגי'],
  ['even', 'בעמוד זוגי'],
  ['continuous', 'רציף (באותו עמוד)']
]
const START_NAME = Object.fromEntries(SECTION_STARTS)
// עד 6 טורים (כמו ב־Word אפשר יותר, אבל ברוחב עמוד רגיל זה הגבול המעשי)
export const MAX_COLS = 6
const MARGINS = /** @type {const} */ (['top', 'bottom', 'inner', 'outer'])

/** תווית קצרה לסימון במסמך @param {any} a */
export function sectionLabel(a) {
  const parts = ['מעבר מקטע', START_NAME[a.start] || START_NAME.page]
  if (a.cols) parts.push(a.cols === 1 ? 'טור אחד' : a.cols + ' טורים')
  if (MARGINS.some(k => a[k] != null)) parts.push('שוליים משלו')
  return parts.join(' · ')
}

/** הגדרות העימוד של מקטע: עותק של meta עם הטורים והשוליים של המקטע @param {any} meta @param {any} a */
export function applySection(meta, a) {
  if (!a || (a.cols == null && a.colGap == null && a.colRule == null && MARGINS.every(k => a[k] == null))) return meta
  const m = JSON.parse(JSON.stringify(meta))
  if (a.cols != null) m.layout.body.columns = Math.max(1, Math.min(MAX_COLS, a.cols))
  if (a.colGap != null) m.layout.body.colGap = a.colGap
  if (a.colRule != null) m.layout.body.colRule = !!a.colRule
  for (const k of MARGINS) if (a[k] != null) m.layout.page[k] = a[k]
  return m
}

/** האם יש טורי גוף: בתבנית "רגיל", ומ־3.28 גם בכל חיבור בפריסת הדפסה (שם התבנית לא משנה) @param {any} meta */
export const colsActive = meta =>
  meta.layout.template === 'regular' || (meta.settings?.printLayout === true && !meta.word && !meta.leaflet)
/** מספר הטורים של הגוף לפי meta @param {any} meta */
export const bodyCols = meta => (colsActive(meta) ? Math.max(1, Math.min(MAX_COLS, meta.layout.body.columns || 1)) : 1)

/** טורי הגוף של בלוק: סגנון הפסקה (cols) גובר על מקטע רציף, שגובר על הגדרת הקטע. רק בתבנית "רגיל".
 * @param {any} meta @param {any} block @param {number|null} contCols */
export function colsFor(meta, block, contCols) {
  const base = bodyCols(meta)
  if (!colsActive(meta)) return base
  // גם לסגנון כותרת יש טורים – 1 = כותרת ברוחב מלא, מעל הטורים (והטורים שלפניה מתאזנים)
  const t = block.type.name
  const st =
    t === 'paragraph'
      ? meta.styles?.para?.[block.attrs.style || meta.settings?.defaultStyle || 'body']
      : t === 'heading'
        ? meta.styles?.heading?.[block.attrs.level]
        : null
  // טורים לפסקה גוברים על הסגנון
  const own = t === 'paragraph' || t === 'heading' ? block.attrs?.cols : null // רק פסקה/כותרת (לטבלה ולטקסט מקביל יש cols אחר)
  const n = own || st?.cols || contCols || base
  return Math.max(1, Math.min(MAX_COLS, n))
}
