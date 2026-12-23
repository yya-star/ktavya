// @ts-check
// מה היה פתוח בפעם הקודמת, למסך הפתיחה: בלי לפתוח את החיבורים, ובלי שטיוטה שלא נשמרה לקובץ תישכח
import { userPrefs } from '../../ctx/prefs.js'
import { latestDraft } from './drafts.js'

/** @typedef {{id:string, title:string, fileName?:string, filePath?:string, modified:string, unsaved:boolean, open:boolean}} SessionRow */

/** @returns {Promise<SessionRow[]>} */
export async function loadSession() {
  const p = userPrefs.prefs
  const open = p.openTabs || []
  const rows = []
  const unread = []
  for (const id of new Set([...open, ...(p.keptDrafts || [])])) {
    try {
      const d = await latestDraft(id)
      // חיבור חדש שלא נכתב בו דבר
      if (!d || (!d.fileName && !d.dirtyFile && d.title === 'חיבור חדש')) continue
      rows.push({
        id,
        title: d.title || '(ללא שם)',
        fileName: d.fileName,
        filePath: d.filePath,
        modified: d.modified,
        unsaved: !!d.dirtyFile || !d.fileName,
        open: open.includes(id)
      })
    } catch (e) {
      console.warn('session draft', id, e)
      unread.push(id)
    }
  }
  // נרשם מיד: פתיחת קובץ אחר מחליפה את openTabs, והטיוטות האלה צריכות להופיע גם בפעם הבאה
  p.keptDrafts = [...rows.filter(r => r.unsaved).map(r => r.id), ...unread]
  userPrefs.savePrefs()
  return rows.sort((a, b) => Number(b.unsaved) - Number(a.unsaved) || (a.modified < b.modified ? 1 : -1))
}
