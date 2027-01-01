// @ts-check
// גבולות של הערת מגיה ושל סימנייה יכולים לעמוד בקובץ בין הפסקאות, ולא בתוכן. מסמך Word פתוח נשמר לפי הפסקאות שלו, ולכן
// הם עוברים לפסקה הסמוכה: סוף – לסוף הפסקה שלפניו, ותחילה – לתחילת הפסקה שאחריו. הטווח נשאר אותו טווח.
const START = ['commentRangeStart', 'bookmarkStart'],
  END = ['commentRangeEnd', 'bookmarkEnd']
const BLOCK = ['body', 'tc', 'sdtContent']

/** הפסקה הקרובה לכיוון הזה @param {Element} mark @param {'previousElementSibling' | 'nextElementSibling'} way */
function beside(mark, way) {
  for (let el = mark[way]; el; el = el[way]) {
    if (el.localName === 'p') return el
    const inside = el.getElementsByTagNameNS(mark.namespaceURI, 'p')
    if (inside.length) return inside[way === 'nextElementSibling' ? 0 : inside.length - 1]
  }
  return null
}

/** @param {Document | Element | null} part */
export function marksIntoParagraphs(part) {
  const root = /** @type {Element | null} */ (part && 'documentElement' in part ? part.documentElement : part)
  if (!root) return
  const marks = names =>
    names
      .flatMap(name => [...root.getElementsByTagNameNS(root.namespaceURI, name)])
      .filter(el => BLOCK.includes(el.parentElement?.localName || ''))
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
  const atStart = (el, p) => {
    const first = p.firstElementChild
    if (first?.localName === 'pPr') first.after(el)
    else p.prepend(el)
  }
  for (const el of marks(START).reverse()) {
    const next = beside(el, 'nextElementSibling')
    if (next) atStart(el, next)
    else beside(el, 'previousElementSibling')?.append(el)
  }
  for (const el of marks(END)) {
    const before = beside(el, 'previousElementSibling')
    if (before) before.append(el)
    else {
      const next = beside(el, 'nextElementSibling')
      if (next) atStart(el, next)
    }
  }
}
