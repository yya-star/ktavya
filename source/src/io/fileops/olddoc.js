// @ts-check
// קובץ Word ישן (‎.doc, Word 97–2003): מומר בזיכרון ל־‎.docx, ומשם נקרא כמו כל מסמך Word. הקובץ שבמחשב לא נכתב: לקובץ
// שנוצר אין handle, ולכן השמירה שואלת איפה לשמור אותו
import { strToU8, zipSync } from 'fflate'
import { convertDoc } from '../doc/convert.js'
import { toast } from '../../ui/dom.js'

const MB = 1024 * 1024
const LIMIT = 100 * MB
const SLOW = 4 * MB // מכאן ההמרה מורגשת, ומוצגת הודעה לפניה

/** מה שהיה בקובץ ולא הומר, במשפטים לרשימת "שינויים בייבוא" @param {Record<string, number>} lost */
export function lostText({ shapes = 0, pictures = 0 }) {
  const out = []
  if (pictures) out.push('תמונות שלא נקראו מקובץ ה־‎.doc, וחסרות בעותק שנפתח: ' + pictures + '.')
  if (shapes) out.push('ציורים שלא נקראו מקובץ ה־‎.doc, וחסרים בעותק שנפתח: ' + shapes + '.')
  return out
}

/** @param {File} file @returns {Promise<{ file: File, lost: string[] }>} זורק DocError כשאי אפשר לקרוא */
export async function docxOf(file) {
  if (file.size > LIMIT) throw new Error('גודל הקובץ עולה על 100 מגה־בייט.')
  if (file.size > SLOW) {
    toast('קורא את קובץ ה־‎.doc. בקובץ גדול זה לוקח כמה שניות.')
    await new Promise(done => setTimeout(done, 50))
  }
  const { parts, lost } = await convertDoc(new Uint8Array(await file.arrayBuffer()))
  /** @type {Record<string, Uint8Array>} */
  const files = {}
  for (const [name, part] of Object.entries(parts)) files[name] = typeof part === 'string' ? strToU8(part) : part
  const name = file.name.replace(/\.\w+$/, '') + '.docx'
  return { file: new File([zipSync(files, { level: 1 })], name, { type: '' }), lost: lostText(lost) }
}
