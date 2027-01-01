// @ts-check
// פתיחה של דף. מעבר בין דפים משתמש באותה לשונית: הדף הקודם נשמר ונסגר, אלא אם נפתח ממקום אחר או שלא נשמר.
import { docState } from '../ctx/doc.js'
import { DiskHandle } from '../io/disk.js'
import { closeTab, switchTab, openText, openWord, saving } from '../io/fileops.js'
import * as files from './files.js'
import { samePath } from './model.js'
import { saveNow } from './autosave.js'

/** @param {string} path */
export const tabOf = path => docState.tabs.find(t => t.handle?.disk && samePath(t.handle.path, path))

/** הלשוניות שנפתחו מתוך מחברת @type {WeakSet<object>} */
const ours = new WeakSet()

/** @param {any} tab */
async function leave(tab) {
  if (!tab || !ours.has(tab)) return
  await saveNow(tab)
  if (tab !== docState.tab && docState.tabs.includes(tab) && !tab.dirty && !saving.has(tab)) await closeTab(tab)
}

let opening = Promise.resolve(/** @type {any} */ (null))
/** לחיצות מהירות על כמה דפים נפתחות לפי הסדר, ולא זו בתוך זו
 * @param {string} path @returns {Promise<any>} הלשונית, או null כשהפתיחה בוטלה */
export function openPage(path) {
  const run = async () => {
    const last = docState.tab,
      had = tabOf(path)
    if (had) {
      if (had !== last) switchTab(had)
    } else {
      const place = await files.open(path),
        handle = new DiskHandle(place.path, place.name),
        file = await handle.getFile()
      if (/\.docx$/i.test(place.name)) await openWord(file, handle, null, { quiet: true })
      else await openText(await file.text(), file.name, handle, { quiet: true })
    }
    const tab = tabOf(path)
    if (!tab || tab !== docState.tab) return null
    if (!had) ours.add(tab)
    if (tab !== last) await leave(last)
    return tab
  }
  opening = opening.catch(() => null).then(run)
  return opening
}
