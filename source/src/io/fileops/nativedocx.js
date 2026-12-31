// @ts-check
// docx כקובץ החיבור: חיבור רושם רגיל (לא "מצב Word") נשמר כקובץ Word שלם – Word מציג אותו כמסמך רגיל, ורושם
// קורא ממנו בחזרה את כל החיבור (הגדרות נסתרות, רמזי פסקה, סימן מותאם לכל סדרת הערות). כל סדרות ההערות נכתבות
// כהערות של Word: סדרה שתפקידה הערות סיום – כהערות סיום, כל השאר – כהערות שוליים.
// הקובץ נבדק לפני דריסה לפי חתימת תוכן, כמו קובץ Word (tab.wordHash, tab.fileStamp).
import { exportDOCX } from '../export.js'
import { userPrefs } from '../../ctx/prefs.js'
import { sha256 } from './content.js'

const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

/** @param {any} meta @returns {Record<string, string>} */
export function docxModes(meta) {
  /** @type {Record<string, string>} */
  const modes = {}
  for (const s of meta.systems || []) modes[s.id] = s.role === 'end' ? 'endnote' : 'footnote'
  return modes
}

/** האם החיבור נשמר כ־docx: קובץ docx שנפתח, או חיבור שעוד לא נשמר כשההעדפה היא docx
 * @param {any} tab */
export function wantsDocx(tab) {
  if (tab.meta?.word) return false
  if (tab.fileName) return /\.docx$/i.test(tab.fileName)
  return userPrefs.prefs.saveFormat !== 'ktav'
}

/** @param {any} tab */
export async function docxPayload(tab) {
  const { blob } = exportDOCX(tab.state.doc, tab.meta, { modes: docxModes(tab.meta) })
  const bytes = new Uint8Array(await blob.arrayBuffer())
  return { text: null, blob: new Blob([bytes], { type: DOCX_TYPE }), detail: '', hash: await sha256(bytes), bytes }
}
