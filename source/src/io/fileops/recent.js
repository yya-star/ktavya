// @ts-check
// רשימת הקבצים האחרונים (prefs.recentFiles): כל קובץ שנפתח או נשמר דרך המפעיל (נתיב אמיתי בדיסק).
// נעוצים נשארים למעלה ולא יוצאים מהרשימה. החלון עצמו ב־ui/dialogs/recent.js.
import { userPrefs } from '../../ctx/prefs.js'

const MAX = 20
/** @typedef {{ path: string, name: string, title?: string, time: number, pinned?: boolean }} RecentFile */

/** @returns {RecentFile[]} */
export function recentFiles() {
  const l = Array.isArray(userPrefs.prefs?.recentFiles) ? userPrefs.prefs.recentFiles : []
  return [...l].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.time - a.time)
}

/** @param {RecentFile[]} list */
function store(list) {
  const pinned = list.filter(f => f.pinned),
    rest = list.filter(f => !f.pinned).sort((a, b) => b.time - a.time)
  userPrefs.prefs.recentFiles = [...pinned, ...rest.slice(0, Math.max(0, MAX - pinned.length))]
  userPrefs.savePrefs?.()
}

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase()

/** נרשם בפתיחה ובשמירה – רק לחיבור עם נתיב בדיסק @param {any} tab */
export function noteRecent(tab) {
  const h = tab?.handle
  if (!h?.disk || !h.path || !userPrefs.prefs) return
  const list = recentFiles(),
    old = list.find(f => same(f.path, h.path))
  store([
    ...list.filter(f => f !== old),
    { path: h.path, name: h.name, title: tab.meta?.title || '', time: Date.now(), pinned: !!old?.pinned }
  ])
}

/** @param {string} path */
export function togglePin(path) {
  store(recentFiles().map(f => (same(f.path, path) ? { ...f, pinned: !f.pinned } : f)))
}

/** @param {string} path */
export function forgetRecent(path) {
  store(recentFiles().filter(f => !same(f.path, path)))
}
