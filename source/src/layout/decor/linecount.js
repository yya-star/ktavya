// @ts-check
// מספור השורות: הספירה עצמה, והשורות של פסקה לפי מה שמצויר בדף. משותף לכל המנועים ולדפי הכתיבה

/** @typedef {{ n: number, section: number }} CountState איפה הספירה עומדת: המספר האחרון, והמקטע */

/** לכל פסקה – מספר המקטע שלה (כל מעבר מקטע מתחיל מקטע חדש) @param {import('prosemirror-model').Node} doc
 * @returns {Map<string, number>} */
export function sectionsOf(doc) {
  const out = new Map()
  let section = 0
  doc.forEach(block => {
    if (block.type.name === 'section_break') return section++
    if (!section) return // המקטע הראשון הוא ברירת המחדל
    if (block.isTextblock) out.set(block.attrs.id, section)
    else
      block.descendants(n => {
        if (n.isTextblock) out.set(n.attrs.id, section)
        return !n.isTextblock
      })
  })
  return out
}

export class LineCount {
  /** @param {import('../../doc/pagedecor.js').Lines} conf @param {Map<string, number>} sections sectionsOf */
  constructor(conf, sections) {
    this.conf = conf
    this.sections = sections
    this.n = conf.start - 1
    this.section = 0
  }
  /** @returns {CountState} */
  get state() {
    return { n: this.n, section: this.section }
  }
  set state({ n, section }) {
    this.n = n
    this.section = section
  }
  page() {
    if (this.conf.mode === 'page') this.n = this.conf.start - 1
  }
  /** השורות הבאות, של הפסקה id: לכל שורה המספר שלה, או 0 כשלא מציגים אותו
   * @param {string} id @param {number} count @returns {number[]} */
  take(id, count) {
    if (this.conf.mode === 'section') {
      const section = this.sections.get(id) || 0
      if (section !== this.section) this.n = this.conf.start - 1
      this.section = section
    }
    return Array.from({ length: count }, () => (++this.n % this.conf.by ? 0 : this.n))
  }
}

/** מה לא ממוספר גם כשהוא בגוף: טבלאות, תוכן עניינים, מפתח, דף שער, ופסקה שהמספור שלה בוטל */
export const UNNUMBERED = 'table,section.titlepage,.toc,.ixblock,figure,[data-noln]'

/** @typedef {{ top: number, bottom: number, col: number }} Line מקום של שורה על המסך; col – הטור שבו היא נמצאת (מ־0) */

/** השורות של פסקה כפי שהן מצוירות. צומת טקסט שנשבר מחזיר מלבן לכל שורה, לפי הסדר; קטעים באותה שורה מתאחדים
 * @param {Element} el @param {(x: number) => number} [colOf] הטור של מקום לרוחב המסך @returns {Line[]} */
export function textLines(el, colOf = () => 0) {
  /** @type {Line[]} */
  const lines = [],
    capped = el.matches('[data-dropcap]')
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: node =>
      node.nodeType === 3
        ? NodeFilter.FILTER_ACCEPT
        : /** @type {Element} */ (node).matches('.pw-w,figure')
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_SKIP
  })
  const range = document.createRange()
  while (walker.nextNode()) {
    range.selectNodeContents(walker.currentNode)
    for (const r of range.getClientRects()) {
      if (!r.height || !r.width) continue
      const now = lines.at(-1),
        col = colOf((r.left + r.right) / 2),
        shared = now ? Math.min(now.bottom, r.bottom) - Math.max(now.top, r.top) : 0
      // אותה שורה: רוב הגובה של הקטן משניהם משותף (ציון מוגבה, אות גדולה)
      if (now?.col === col && shared > Math.min(now.bottom - now.top, r.height) * 0.4) {
        // אות פותחת גבוהה מכמה שורות: השורה הראשונה היא הטקסט שלידה, וכל שורה אחריה נספרת לחוד
        const cap = capped && lines.length === 1 && r.height < (now.bottom - now.top) * 0.7
        now.top = cap ? r.top : Math.min(now.top, r.top)
        now.bottom = cap ? r.bottom : Math.max(now.bottom, r.bottom)
      } else lines.push({ top: r.top, bottom: r.bottom, col })
    }
  }
  if (lines.length) return lines
  // פסקה ריקה היא שורה אחת; פסקה שהתצוגה הסתירה (מחיקה שלא מוצגת) אינה שורה
  const r = el.getBoundingClientRect()
  return !r.height ? [] : [{ top: r.top, bottom: r.bottom, col: colOf((r.left + r.right) / 2) }]
}

/** הטורים של מיכל על המסך: הקצה הימני והרוחב של כל טור, מימין לשמאל
 * @param {number} right @param {number} width רוחב הטור @param {number} gap @param {number} count */
export function columnsAt(right, width, gap, count) {
  return {
    gap: count > 1 ? gap : 0,
    edge: col => right - col * (width + gap),
    of: x => Math.max(0, Math.min(count - 1, Math.floor((right - x + gap / 2) / (width + gap))))
  }
}
/** הטורים של אלמנט לפי העיצוב שלו (CSS columns) @param {Element} el @param {number} scale הקטנת התצוגה */
export function columnsOf(el, scale) {
  const box = el.getBoundingClientRect(),
    cs = getComputedStyle(el),
    size = v => (parseFloat(v) || 0) * scale,
    count = Math.max(1, parseInt(cs.columnCount) || 1),
    gap = count > 1 ? size(cs.columnGap) : 0,
    right = box.right - size(cs.paddingRight) - size(cs.borderRightWidth),
    left = box.left + size(cs.paddingLeft) + size(cs.borderLeftWidth)
  return columnsAt(right, (right - left - (count - 1) * gap) / count, gap, count)
}
