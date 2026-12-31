// @ts-check
// מקטעים כמו ב־Word. צומת section_break פותח מקטע חדש; המאפיינים שלו חלים על המקטע שאחריו
// (המקטע הראשון – לפי הגדרות החיבור). start: page | odd | even | continuous (רציף).
// cols / colGap / top / bottom / inner / outer / w / h: null = כמו בחיבור. מידות במ״מ.
// pnFmt / pnStart / pnHide – מספור העמודים מהמקטע והלאה (doc/pagenumbers.js); hf – כותרות משלו (doc/headers.js), null = כמו
// במקטע הקודם. כל אלה, והמידות, רק במקטע שמתחיל בעמוד חדש.
// ב־DOCX: כל מקטע נכתב כ־w:sectPr (טורים ב־w:cols, שוליים ב־w:pgMar, התחלה ב־w:type) – io/export/docx.js, io/docx/read.js.

export const SECTION_ATTRS = {
  start: 'page',
  cols: null,
  colGap: null,
  colRule: null,
  top: null,
  bottom: null,
  inner: null,
  outer: null,
  w: null,
  h: null,
  pnFmt: null,
  pnStart: null,
  pnHide: null,
  hf: null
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
  if (a.w && a.h) parts.push(a.w > a.h ? 'עמוד לרוחב' : 'עמוד לאורך')
  if (MARGINS.some(k => a[k] != null)) parts.push('שוליים משלו')
  if (a.pnFmt || a.pnStart != null || a.pnHide) parts.push('מספור עמודים משלו')
  if (a.hf) parts.push('כותרות משלו')
  return parts.join(' · ')
}

/** למקטע יש דף אחר: מידות או שוליים משלו @param {any} a */
export const ownPage = a => !!a && a.start !== 'continuous' && (!!(a.w && a.h) || MARGINS.some(k => a[k] != null))

/** @typedef {{ node: import('prosemirror-model').Node, pos: number }} Section */
/** @param {import('prosemirror-model').Node} n */
export const opensSection = n => n.type.name === 'section_break' && n.attrs.start !== 'continuous'
/** מעבר המקטע שפתח את המקטע שבמקום pos, או null במקטע הראשון. מעבר שמסומן עכשיו נחשב למקטע שהוא פותח
 * @param {import('prosemirror-model').Node} doc @param {number} pos @returns {Section | null} */
export function sectionAt(doc, pos) {
  /** @type {Section | null} */
  let found = null
  doc.forEach((node, at) => {
    if (opensSection(node) && at <= pos) found = { node, pos: at }
  })
  return found
}
/** הדף והשוליים במקום pos: של המקטע שלו @param {any} meta @param {import('prosemirror-model').Node} doc @param {number} pos */
export const pageAt = (meta, doc, pos) => applySection(meta, sectionAt(doc, pos)?.node.attrs).layout.page

/** הגדרות העימוד של מקטע: עותק של meta עם הטורים והשוליים של המקטע @param {any} meta @param {any} a */
export function applySection(meta, a) {
  if (!a || (a.cols == null && a.colGap == null && a.colRule == null && !ownPage(a))) return meta
  const m = JSON.parse(JSON.stringify(meta))
  if (a.cols != null) m.layout.body.columns = Math.max(1, Math.min(MAX_COLS, a.cols))
  if (a.colGap != null) m.layout.body.colGap = a.colGap
  if (a.colRule != null) m.layout.body.colRule = !!a.colRule
  // room – המקום שכותרת גבוהה צריכה (layout/hfzones.js)
  const { room } = m.layout.page
  for (const k of MARGINS) if (a[k] != null) m.layout.page[k] = Math.max(a[k], room?.[k] || 0)
  if (ownPage(a) && a.w && a.h) Object.assign(m.layout.page, { w: a.w, h: a.h })
  return m
}

/** תבניות שבהן הפירושים עומדים בצדי הטקסט: הטקסט הראשי בטור אחד תמיד @param {any} meta */
export const sidesTemplate = meta => meta.layout.template === 'gemara' || meta.layout.template === 'sa'
/** האם רואים עכשיו טורי גוף: "רגיל", משנה ברורה, וכל חיבור בפריסת הדפסה (שם התבנית לא משנה) @param {any} meta */
export const colsActive = meta =>
  ['regular', 'mb'].includes(meta.layout.template) ||
  (meta.settings?.printLayout === true && !meta.word && !meta.leaflet)
/** האם אפשר לקבוע טורי גוף. גם כשהעימוד הנוכחי לא מציג אותם הם נשמרים בחיבור @param {any} meta */
export const colsSettable = meta => colsActive(meta) || (!meta.word && !meta.leaflet)
/** מספר הטורים של הגוף לפי meta @param {any} meta */
export const bodyCols = meta => (colsActive(meta) ? Math.max(1, Math.min(MAX_COLS, meta.layout.body.columns || 1)) : 1)

/** טורי הגוף של בלוק כפי שרואים אותם עכשיו @param {any} meta @param {any} block @param {number|null} contCols */
export const colsFor = (meta, block, contCols) => (colsActive(meta) ? chosenCols(meta, block, contCols) : 1)

/** טורי הגוף של בלוק בעימוד הספר, שבו התבנית קובעת גם כשהחיבור נכתב בפריסת הדפסה
 * @param {any} meta @param {any} block @param {number|null} contCols */
export const bookColsFor = (meta, block, contCols) => (sidesTemplate(meta) ? 1 : colsFor(meta, block, contCols))

/** מה שנקבע לבלוק בחיבור, גם אם העימוד הנוכחי לא מציג טורים: סגנון הפסקה (cols) גובר על מקטע רציף, שגובר על הגדרת הקטע
 * @param {any} meta @param {any} block @param {number|null} contCols */
export function chosenCols(meta, block, contCols) {
  const base = meta.layout.body.columns || 1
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
