// @ts-check
// קובץ שפתוח לעריכה במקום אחר (Word, תוכנה אחרת או רושם במחשב אחר). הבדיקה עצמה – windows-exe-go/inuse.go.
// המשתמש בוחר: קריאה בלבד, עותק שישולב אחר כך, או קריאה עם הודעה כשהקובץ מתפנה. הבחירה נרשמת בלשונית (tab.away)
// ובטיוטה שלה, והלשונית אינה קשורה לקובץ עד שהוא פנוי. הפס והמעקב – ui/shell/inusebar.js.
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { disk, diskApi } from '../disk.js'
import { serializeTab, store } from '../storage.js'
import { inUseDialog } from '../../ui/dialogs/inuse.js'

/** @typedef {{ busy: boolean, missing?: boolean, app?: 'word' | 'roshem', by?: string, host?: string, here?: boolean }} FileUse */
/** mode: read – קריאה בלבד; wait – קריאה, והודעה כשהקובץ מתפנה; merge – עותק לעריכה שישולב בקובץ.
 * stamp – חתימת הקובץ כשנפתח; base – הגרסה השמורה שלו, לשילוב
 * @typedef {{ mode: 'read' | 'wait' | 'merge', path: string, name: string, use: FileUse, stamp: string | null, base?: number }} Away */

/** @param {{ disk?: boolean, path?: string } | null} handle @returns {Promise<FileUse | null>} null – אי אפשר לבדוק */
export async function useOf(handle) {
  if (!handle?.disk || !handle.path) return null
  try {
    return await diskApi('/api/file/use', { path: handle.path })
  } catch (e) {
    console.warn('file use', e)
    return null
  }
}

/** @param {FileUse | null | undefined} use */
export function holderText(use) {
  if (use?.app === 'word') return use.by ? 'פתוח ב־Word אצל ' + use.by : 'פתוח ב־Word'
  if (use?.app !== 'roshem') return 'פתוח בתוכנה אחרת'
  if (use.here) return 'פתוח בחלון אחר של רושם במחשב הזה'
  return 'פתוח ברושם' + (use.by ? ' אצל ' + use.by : '') + (use.host ? ' (מחשב ' + use.host + ')' : '')
}

/** לפני פתיחה: null – אפשר לפתוח כרגיל; cancel – המשתמש ויתר
 * @param {any} handle @param {string} name @param {string | null} stamp @param {boolean} mergeable
 * @returns {Promise<Away | 'cancel' | null>} */
export async function askAway(handle, name, stamp, mergeable) {
  const use = await useOf(handle)
  if (!use?.busy) return null
  const mode = await inUseDialog(name, holderText(use), mergeable)
  return mode ? { mode, path: handle.path, name, use, stamp } : 'cancel'
}

/** לשונית חדשה, בלי קשר לקובץ עצמו @param {any} tab @param {Away} away */
export async function setAway(tab, away) {
  tab.away = away
  if (away.mode !== 'merge') return
  tab.dirty = true
  // בלי הגרסה הזאת אין לפי מה לשלב, ולכן כישלון כאן עוצר את הפתיחה
  away.base = await store.addVersion(
    tab.docId,
    'הקובץ המקורי, לפני יצירת העותק',
    JSON.stringify(serializeTab(tab)),
    'beforeOpen'
  )
}

/** הודעה על שמירה שנדחתה, עם השם של מי שמחזיק בקובץ @param {any} handle @param {string} fallback */
export async function lockedMessage(handle, fallback) {
  const use = await useOf(handle)
  if (!use?.busy) return fallback
  return `אי אפשר לשמור: הקובץ ״${handle.name}״ ${holderText(use)}. סגרו אותו שם ונסו שוב, או שמרו בשם אחר.`
}

// הקבצים שפתוחים כאן, כדי שרושם אחר שפותח אחד מהם יידע
let held = ''
function holdOpen() {
  if (!disk.on) return
  const paths = [...new Set(docState.tabs.flatMap(tab => (tab.handle?.disk ? [tab.handle.path] : [])))].sort(),
    key = JSON.stringify(paths)
  if (key === held) return
  held = key
  diskApi('/api/file/hold', { paths }).catch(e => console.warn('file hold', e))
}
export const installFileHold = () => events.on('tabs', holdOpen)
