// @ts-check
// הציון שבמקום ציור שרושם לא מציג. הוא נראה רק בזמן הכתיבה: בעמודים ובהדפסה המקום שלו נשאר ריק

/** הציון כטקסט: בהערות, ובטיוטה שנפתחה לפני שהציון נעשה אובייקט. השמירה מזהה לפיו את הציור שבקובץ, ולכן הוא קבוע */
export const OBJECT_TEXT = '[תמונה או אובייקט]'
export const OBJECTS = /\[תמונה או אובייקט\]/g

const CHART = /\/(chart|chartex)$/,
  DIAGRAM = /\/diagram$/,
  SHAPE = /wordprocessingShape$/

/** מה הציור, לפי סוג התוכן שלו @param {Element} node @returns {string} */
export function objectLabel(node) {
  if (node.localName === 'object') return '[אובייקט מתוכנה אחרת]'
  const uri = node.getElementsByTagNameNS('*', 'graphicData')[0]?.getAttribute('uri') || ''
  return CHART.test(uri) ? '[תרשים]' : DIAGRAM.test(uri) ? '[תרשים SmartArt]' : SHAPE.test(uri) ? '[צורה]' : '[ציור]'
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
  if (!root.textContent?.includes(OBJECT_TEXT)) return
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT),
    /** @type {{ node: Text, at: number }[]} */
    texts = []
  let all = ''
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    texts.push({ node: /** @type {Text} */ (n), at: all.length })
    all += n.nodeValue
  }
  const found = [...all.matchAll(OBJECTS)].map(m => m.index).reverse()
  // מהסוף: חיתוך של טקסט לא מזיז את מה שלפניו
  for (const { node, at } of texts.reverse())
    for (const start of found) {
      const from = Math.max(0, start - at),
        to = Math.min(node.length, start + OBJECT_TEXT.length - at)
      if (from >= to) continue
      const part = node.splitText(from)
      part.splitText(to - from)
      const box = document.createElement('span')
      box.style.visibility = 'hidden'
      part.replaceWith(box)
      box.append(part)
    }
}
