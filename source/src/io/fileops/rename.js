// @ts-check
// שינוי שם החיבור משנה גם את שם הקובץ בדיסק, כשהחיבור שמור בקובץ דרך המפעיל.
// הקובץ נשאר באותה תיקייה ובאותה סיומת; קובץ קיים בשם החדש לא נדרס.
import { disk, diskApi } from '../disk.js'
import { forgetRecent, noteRecent } from './recent.js'

/** שם קובץ חוקי ב־Windows מתוך שם החיבור @param {string} title */
export function fileNameFor(title) {
  return String(title)
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .replace(/[. ]+$/, '')
    .trim()
    .slice(0, 150)
}

/**
 * @param {any} tab
 * @param {string} title
 * @returns {Promise<{ok: boolean, name?: string, reason?: string}>}
 */
export async function renameTabFile(tab, title) {
  const h = tab?.handle
  if (!disk.on || !h?.disk || !h.path) return { ok: false, reason: 'nofile' }
  const ext = (h.name.match(/\.[^.\\/]+$/) || [''])[0]
  const base = fileNameFor(title)
  if (!base) return { ok: false, reason: 'name' }
  const name = base + ext
  if (name === h.name) return { ok: true, name }
  const oldPath = h.path
  try {
    const r = await diskApi('/api/file/rename', { path: oldPath, name })
    h.path = r.path
    h.name = r.name
    tab.fileName = r.name
    forgetRecent(oldPath)
    noteRecent(tab)
    return { ok: true, name: r.name }
  } catch (e) {
    const status = /** @type {any} */ (e).status
    return { ok: false, reason: status === 409 ? 'exists' : status === 423 ? 'locked' : 'error' }
  }
}
