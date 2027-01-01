// @ts-check
// דף שנמצא בתיקייה של מחברת נשמר לבד לקובץ: בהפסקה בכתיבה, במעבר לחיבור אחר וביציאה מהחלון.
// השמירה עצמה היא השמירה הרגילה (io/fileops/save.js), ולכן גם כאן קובץ שהשתנה מחוץ לרושם לא נדרס.
import { docState } from '../ctx/doc.js'
import { events } from '../ctx/events.js'
import { services } from '../ctx/services.js'
import { saveCurrent, saving } from '../io/fileops/save.js'
import { notebooks, read } from './files.js'
import { inside, samePath } from './model.js'

const PAUSE = 2000,
  SHARE = 20 // במסמך גדול שהשמירה שלו ארוכה, ההפסקה מתארכת כדי שהשמירה לא תורגש בכתיבה
/** @type {string[]} */
let roots = []
/** @param {{ root: string }[]} list */
export const setRoots = list => (roots = list.map(n => n.root))

/** @param {any} tab */
export const savesItself = tab =>
  !!tab?.handle?.disk && !tab.restoredDirty && roots.some(root => inside(root, tab.handle.path) != null)

/** קריאת המחברת. ב־Windows קובץ שנשמר נעלם לרגע בזמן ההחלפה, ולכן כשדף פתוח חסר ברשימה קוראים שוב.
 * קובץ שבאמת נמחק או הועבר מחוץ לרושם רק מאריך את הקריאה בשנייה @param {string} root */
export async function readSaved(root) {
  for (let tries = 5; ; tries--) {
    const view = await read(root),
      missing = docState.tabs.some(({ handle }) => {
        const at = handle?.disk && /\.(docx|ktav)$/i.test(handle.path) ? inside(root, handle.path) : null
        return at != null && !view.files.some(f => samePath(f.path, handle.path))
      })
    if (!missing || view.more || !tries) return view
    await new Promise(done => setTimeout(done, 200))
  }
}

let cost = 0
/** @param {any} tab */
export async function saveNow(tab) {
  for (let i = 0; saving.has(tab) && i < 200; i++) await new Promise(done => setTimeout(done, 50))
  if (!savesItself(tab) || !tab.dirty || !docState.tabs.includes(tab)) return
  const start = performance.now()
  await saveCurrent(tab, { quiet: true })
  cost = performance.now() - start
}
const quietly = tab => void saveNow(tab).catch(e => services.logError?.(e, 'notebooks: שמירה'))

let timer = 0,
  current = docState.tab
events.on('doc', () => {
  clearTimeout(timer)
  const tab = docState.tab
  if (savesItself(tab)) timer = window.setTimeout(() => quietly(tab), Math.max(PAUSE, cost * SHARE))
})
events.on('tab', () => {
  if (current !== docState.tab) quietly(current)
  current = docState.tab
})
window.addEventListener('blur', () => quietly(docState.tab))

notebooks()
  .then(setRoots)
  .catch(e => services.logError?.(e, 'notebooks'))
