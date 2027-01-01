// @ts-check
// הציון שבמקום ציור שרושם לא מציג. הוא נראה רק בזמן הכתיבה: בעמודים ובהדפסה המקום שלו נשאר ריק

/** הציון כטקסט שהיה עד 0.4.0. הוא נשאר בטיוטות ובחיבורים מאז */
export const OBJECT_TEXT = '[תמונה או אובייקט]'
const CHART_TEXT = '[תרשים מ־Word]',
  SHAPE_TEXT = '[צורה מ־Word]',
  PICTURE_TEXT = '[תמונה מ־Word]',
  OTHER_TEXT = '[אובייקט מתוכנה אחרת]',
  DRAWING_TEXT = '[ציור מ־Word]'
/** כל הציונים שנכתבים כטקסט, בהערות ובהמרה לחיבור. השמירה וההדפסה מזהות לפיהם את הציור, ולכן הנוסח קבוע ולא שכיח */
export const OBJECT_TEXTS = [OBJECT_TEXT, CHART_TEXT, SHAPE_TEXT, PICTURE_TEXT, OTHER_TEXT, DRAWING_TEXT]
export const OBJECTS = new RegExp(OBJECT_TEXTS.map(t => t.replace(/[[\]]/g, '\\$&')).join('|'), 'g')

const CHART = /\/(chart|chartex)$/,
  DIAGRAM = /\/diagram$/,
  SHAPE = /wordprocessingShape$/

/** מה הציור, לפי סוג התוכן שלו @param {Element} node @returns {string} */
export function objectLabel(node) {
  if (node.localName === 'object') return '[אובייקט מתוכנה אחרת]'
  const uri = node.getElementsByTagNameNS('*', 'graphicData')[0]?.getAttribute('uri') || ''
  return CHART.test(uri) ? '[תרשים]' : DIAGRAM.test(uri) ? '[תרשים SmartArt]' : SHAPE.test(uri) ? '[צורה]' : '[ציור]'
}

/** הציון כטקסט @param {Element} node @param {boolean} picture @returns {string} */
export function objectText(node, picture) {
  if (node.localName === 'object') return OTHER_TEXT
  if (picture) return PICTURE_TEXT
  const label = objectLabel(node)
  return label === '[צורה]' ? SHAPE_TEXT : label.startsWith('[תרשים') ? CHART_TEXT : DRAWING_TEXT
}

// בעותק שממנו בונים עמודים: תווים בלי רוחב ובלי ציור, באורך של הציון, כדי שהמקומות בפסקה יישארו כמו במסמך
const START = '\u2063',
  FILL = '\u2060'
/** @param {string} label */
export const blankMark = label => START + FILL.repeat(Math.max(0, label.length - 1))
/** כמה ציונים יש בטקסט של עמוד @param {string} text */
export const blanksIn = text => text.split(START).length - 1

/** הציון שכתוב כטקסט לא מודפס. המקום שלו נשאר, כדי שהשורות לא יזוזו @param {HTMLElement} root */
export function hideMarks(root) {
  if (!root.textContent?.match(OBJECTS)) return
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT),
    /** @type {{ node: Text, at: number }[]} */
    texts = []
  let all = ''
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    texts.push({ node: /** @type {Text} */ (n), at: all.length })
    all += n.nodeValue
  }
  const found = [...all.matchAll(OBJECTS)].map(m => ({ start: m.index, size: m[0].length })).reverse()
  // מהסוף: חיתוך של טקסט לא מזיז את מה שלפניו
  for (const { node, at } of texts.reverse())
    for (const { start, size } of found) {
      const from = Math.max(0, start - at),
        to = Math.min(node.length, start + size - at)
      if (from >= to) continue
      const part = node.splitText(from)
      part.splitText(to - from)
      const box = document.createElement('span')
      box.style.visibility = 'hidden'
      part.replaceWith(box)
      box.append(part)
    }
}
