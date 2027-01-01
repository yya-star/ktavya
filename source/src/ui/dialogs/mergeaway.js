// @ts-check
// שילוב של עותק שנערך כשהקובץ היה בשימוש, עם הקובץ כמו שהוא עכשיו: כמו "שילוב תיקונים", לפי הקובץ שממנו נוצר העותק
import { authorName } from '../../doc/author.js'
import { mergeCopies } from '../../editor/compare/index.js'
import { hasChanges } from '../../editor/track/resolve.js'
import { documentOf, fromText, readDocument, reviewerOf } from '../../io/fileops/comparesource.js'
import { store } from '../../io/storage.js'
import { selectedVersion } from '../../io/versionHistory.js'
import { toast } from '../dom.js'
import { openMerged } from './comparedocs.js'

/** @param {any} tab @param {File} file @param {string} text תוכן הקובץ, בחיבור רושם @param {any} handle null – הקובץ פתוח בלשונית אחרת
 * @returns {Promise<boolean>} האם נפתח מסמך משולב */
export async function mergeAway(tab, file, text, handle) {
  const { away } = tab
  toast('משלב את השינויים…')
  const base = await fromText((await selectedVersion(store, { vid: away.base }, tab.docId)).json),
    theirs = await readDocument(file)
  if (!theirs) return false
  const mine = await documentOf(tab),
    other = reviewerOf(theirs) || away.use?.by || 'הקובץ המקורי',
    me = authorName() || 'העותק שלי'
  const merged = await mergeCopies(
    base,
    [
      { source: theirs, author: other },
      { source: mine, author: me === other ? me + ' (עותק)' : me }
    ],
    { look: 0 }
  )
  // מסמך Word משולב נעשה חיבור רושם, וקובץ מוגן בסיסמה היה נשמר בלי ההגנה: בשניהם המשתמש בוחר לאן לשמור
  const direct = handle && !tab.meta.word && !tab.locked && hasChanges(merged.doc)
  openMerged('שילוב – ' + theirs.title, merged, theirs.orphans, direct ? { handle, text } : null)()
  return hasChanges(merged.doc)
}
