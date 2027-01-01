// @ts-check
// מה שבמסמך Word ואינו יוצא במלואו בעימוד לפי תבנית: לתצוגת העימוד ולחלונית ההדפסה
import { missing } from './copy.js'
import { wordFacts } from './notestyles.js'

/** @param {{ drawings: number, boxes: number, rows: number }} count @param {number} pageSizes @param {boolean} heads
 * @returns {string[]} */
export function lackLines({ drawings, boxes, rows }, pageSizes, heads) {
  return /** @type {string[]} */ (
    [
      drawings && 'ציורים שבמקומם כתוב "תמונה או אובייקט": ' + drawings,
      boxes && 'תיבות טקסט שמהן מוצג הטקסט בלבד: ' + boxes,
      rows && 'שורות של טבלה מורכבת שמהן מוצג הטקסט בלבד: ' + rows,
      pageSizes > 1 && 'במסמך יש דפים בגדלים שונים, וכאן כולם בגודל של הראשון',
      heads && 'הכותרת העליונה והתחתונה של Word לא מוצגות'
    ].filter(Boolean)
  )
}

/** @param {import('prosemirror-model').Node} doc @param {any} pkg @param {string[]} left הגדרות שבקובץ ולא הוחלו */
export async function lackList(doc, pkg, left) {
  const { pageSizes, heads } = await wordFacts(pkg)
  return [...lackLines(missing(doc), pageSizes, heads), ...left.map(name => 'הגדרה שבקובץ ולא הוחלה: ' + name)]
}
