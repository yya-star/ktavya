// @ts-check
// גבולות של הערת מגיה, של סימנייה ושל קטע שהוזז במעקב יכולים לעמוד בקובץ בין הפסקאות, ולא בתוכן. מסמך Word פתוח נשמר לפי הפסקאות שלו, ולכן
// הם עוברים לפסקה הסמוכה: סוף – לסוף הפסקה שלפניו, ותחילה – לתחילת הפסקה שאחריו. הטווח נשאר אותו טווח.
const RANGES = ['commentRange', 'bookmark', 'moveFromRange', 'moveToRange', 'perm'],
  START = RANGES.map(name => name + 'Start'),
  END = RANGES.map(name => name + 'End')
const BLOCK = ['body', 'tbl', 'tr', 'tc', 'sdtContent']

/** הפסקה הקרובה לכיוון הזה @param {Element} mark @param {'previousElementSibling' | 'nextElementSibling'} way */
function beside(mark, way) {
  for (let el = mark[way]; el; el = el[way]) {
    if (el.localName === 'p') return el
    const inside = el.getElementsByTagNameNS(mark.namespaceURI, 'p')
    if (inside.length) return inside[way === 'nextElementSibling' ? 0 : inside.length - 1]
  }
  return null
}

const keyOf = (/** @type {Element} */ el) =>
  el.localName.replace(/Start$|End$/, ' ') + el.getAttributeNS(el.namespaceURI, 'id')

/** @param {Document | Element | null} part */
export function marksIntoParagraphs(part) {
  const root = /** @type {Element | null} */ (part && 'documentElement' in part ? part.documentElement : part)
  if (!root) return
  const marks = [...START, ...END]
    .flatMap(name => [...root.getElementsByTagNameNS(root.namespaceURI, name)])
    .filter(el => BLOCK.includes(el.parentElement?.localName || ''))
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    .map(el => ({
      el,
      before: beside(el, 'previousElementSibling'),
      after: beside(el, 'nextElementSibling')
    }))
  // טווח ריק, שאין פסקה בין התחילה לסוף שלו, עובר כולו יחד. אחרת הסוף היה יוצא לפני התחילה
  /** @type {Map<string, Element | null>} */
  const opened = new Map()
  /** @type {typeof marks} */
  const forward = []
  for (const mark of marks) {
    const { el, before, after } = mark,
      starts = START.includes(el.localName),
      key = keyOf(el)
    if (starts) opened.set(key, before)
    const empty = !starts && opened.has(key) && opened.get(key) === before
    if (after && (starts || empty || !before)) forward.push(mark)
    else before?.append(el)
  }
  for (const { el, after } of forward.reverse()) {
    const first = after?.firstElementChild
    if (first?.localName === 'pPr') first.after(el)
    else after?.prepend(el)
  }
}
