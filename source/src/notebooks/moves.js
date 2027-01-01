// @ts-check
// שינוי שם והעברה של קבצים, כולל מה שפתוח: לפני הפעולה השינויים נשמרים, ובזמן הפעולה אי אפשר לשמור למקום הישן.
// אחריה הלשונית, רשימת האחרונים והקישורים בכל המחברות מצביעים למקום החדש.
import { docState } from '../ctx/doc.js'
import { events } from '../ctx/events.js'
import { closeTab, setDocTitle } from '../io/fileops/tabs.js'
import { saveCurrent, saving } from '../io/fileops/save.js'
import { markChanged, saveDraft } from '../io/fileops/drafts.js'
import { forgetRecent, noteRecent } from '../io/fileops/recent.js'
import * as files from './files.js'
import * as model from './model.js'

export class Unsaved extends Error {}

/** @param {any} tab @param {string} path */
async function follow(tab, path) {
  const old = tab.handle.path,
    had = model.titleOf(old),
    name = path.replace(/^.*[\\/]/, '')
  tab.handle.path = path
  tab.handle.name = name
  tab.fileName = name
  if (tab.wordFile) tab.wordFile = name
  if (tab.meta.title === had && had !== model.titleOf(path)) {
    tab.meta.title = model.titleOf(path)
    // בקובץ Word הכותרת של הלשונית היא שם הקובץ. בחיבור רושם היא כתובה בחיבור עצמו, וצריך לשמור אותה
    if (tab.meta.word) tab.metaSnapshot = JSON.stringify(tab.meta)
    else markChanged(tab)
    if (tab === docState.tab) setDocTitle(tab.meta.title)
  }
  forgetRecent(old)
  noteRecent(tab)
  // הנתיב רשום גם בטיוטה, וממנה הלשונית נפתחת בהפעלה הבאה
  await saveDraft(tab)
}

/** @template T @param {any[]} tabs @param {() => Promise<T>} act @returns {Promise<T>} */
async function withTabs(tabs, act) {
  for (const tab of tabs) {
    for (let i = 0; saving.has(tab) && i < 200; i++) await new Promise(done => setTimeout(done, 50))
    if (tab.dirty && !tab.restoredDirty) await saveCurrent(tab, { quiet: true })
    if (tab.dirty || saving.has(tab)) throw new Unsaved()
  }
  for (const tab of tabs) saving.add(tab)
  try {
    return await act()
  } finally {
    for (const tab of tabs) {
      saving.delete(tab)
      if (tab.dirty && docState.tabs.includes(tab))
        saveCurrent(tab, { quiet: true }).catch(e => console.warn('notebooks: שמירה', e))
    }
    if (tabs.length) events.emit('tabs')
  }
}

const openAt = test => docState.tabs.filter(t => t.handle?.disk && test(t.handle.path))

/** @param {string} path @param {string} root @param {string} section @param {string} [name] עם סיומת */
export function moveFile(path, root, section, name) {
  const tabs = openAt(p => model.samePath(p, path))
  return withTabs(tabs, async () => {
    const place = await files.move(path, root, section, name)
    for (const tab of tabs) await follow(tab, place.path)
    return place
  })
}

/** ביטול של העברה: למקום ולשם הקודמים, רק אם הם פנויים @param {string} path @param {string} token */
export function moveBack(path, token) {
  const tabs = openAt(p => model.samePath(p, path))
  return withTabs(tabs, async () => {
    const place = await files.moveBack(token)
    for (const tab of tabs) await follow(tab, place.path)
    return place
  })
}

/** הקובץ עובר לסל המיחזור עם כל מה שנכתב בו, ורק אחר כך הלשונית שלו נסגרת
 * @param {string} path @returns {Promise<{ token: string, wasOpen: boolean }>} */
export async function trashFile(path) {
  const tabs = openAt(p => model.samePath(p, path)),
    wasOpen = tabs.includes(docState.tab)
  return withTabs(tabs, async () => {
    const token = await files.trash(path)
    // אות שהוקלדה בזמן המחיקה דוחה את הסגירה. סוגרים שוב, כדי שלא תישאר לשונית של קובץ שנמחק
    for (const tab of tabs) {
      saving.delete(tab)
      for (let i = 0; i < 3 && !(await closeTab(tab, { force: true })); i++);
    }
    return { token, wasOpen }
  })
}

/** @param {files.NotebookView} view @param {string} section @param {string} name */
export function moveFolder(view, section, name) {
  const at = section ? model.realPath(view.root, './' + section) : view.root,
    tabs = openAt(p => model.inside(at, p) != null)
  return withTabs(tabs, async () => {
    const moved = await files.renameFolder(view.root, section, name),
      sep = moved.to.includes('\\') ? '\\' : '/'
    for (const tab of tabs) await follow(tab, moved.to + sep + model.inside(at, tab.handle.path).replace(/\//g, sep))
    return moved
  })
}

/** קישורים אל הקובץ או התיקייה ממחברות אחרות. מחברת שלא נקראת לא מעכבת את הפעולה, שכבר נעשתה
 * @param {string} from @param {string} to @param {string} except המחברת הפתוחה, שמתעדכנת בחלונית */
export async function fixLinks(from, to, except) {
  for (const book of await files.notebooks())
    if (!book.missing && book.root !== except)
      try {
        const view = await files.read(book.root),
          order = model.readOrder(view.meta)
        if (order && model.followMove(order, book.root, from, to))
          await files.writeMeta(book.root, JSON.stringify(order, null, 1), view.stamp)
      } catch (e) {
        console.warn('notebooks: קישורים', e)
      }
}
