// @ts-check
// אילו חיבורים פתוחים (prefs.openTabs), ואילו טיוטות מהפעלות קודמות עוד מחכות במסך הפתיחה (prefs.keptDrafts)
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { runtime } from '../../ctx/runtime.js'

export function rememberTabs() {
  const open = docState.tabs.filter(t => !t.placeholder).map(t => t.docId)
  // חיבורים שעוד לא נטענו (המאגר לא הגיב בפתיחה) נשארים ברשימה
  userPrefs.prefs.openTabs = [...new Set([...(runtime.pendingTabIds || []), ...open])]
  userPrefs.prefs.keptDrafts = (userPrefs.prefs.keptDrafts || []).filter(id => !open.includes(id))
  userPrefs.savePrefs()
}

/** הסרה ממסך הפתיחה. הטיוטה עצמה נשארת בחלון הטיוטות @param {string} id */
export function forgetSession(id) {
  for (const key of ['openTabs', 'keptDrafts'])
    userPrefs.prefs[key] = (userPrefs.prefs[key] || []).filter(x => x !== id)
  userPrefs.savePrefs()
}
