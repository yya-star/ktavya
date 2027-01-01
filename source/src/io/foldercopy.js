// @ts-check
// עותק נוסף של החיבורים בתיקייה או בכונן שהמשתמש בחר (docs/auto-backup.md, windows-exe-go/backup.go).
// עותק נכתב אחרי כל גיבוי אוטומטי, בסגירת חיבור וביציאה. כשהכונן מנותק החיבור נרשם, והעותק האחרון שלו נכתב כשהוא חוזר
import { docState } from '../ctx/doc.js'
import { events } from '../ctx/events.js'
import { blobToB64, diskApi, ls } from './disk.js'
import { latestDraft } from './fileops/drafts.js'
import { ownExt } from './fileops/picker.js'
import { payloadFor } from './fileops/save.js'
import { surplusVersions } from './versionKeep.js'

/** @typedef {'off' | 'ok' | 'missing' | 'other' | 'full' | 'denied' | 'failed'} CopyState */

const WAITING = 'ky-folder-waiting'
// הכונן מנותק, אין הרשאה, אין מקום: אותה תקלה הייתה חוזרת בכל החיבורים
const FOLDER_ERRORS = [409, 423, 507]
export const copyTiming = { retry: 5 * 60000, exit: 5000 }

/** מה שיש להציג: מצב התיקייה, והחיבורים שאין להם עותק כי הסיסמה שלהם לא ידועה
 * @type {{ state: CopyState, dir: string, last: number, sameDrive: boolean, locked: Map<string, string> }} */
export const folderCopy = { state: 'off', dir: '', last: 0, sameDrive: false, locked: new Map() }

let api = diskApi
/** הגרסה של החיבור שכבר נכתבה @type {WeakMap<any, number>} */
const copied = new WeakMap()
/** חיבורים שיש להם עותק בתיקייה הנוכחית, מאז שהתוכנה נפתחה @type {Set<string>} */
const everCopied = new Set()
/** חיבורים שמחכים לעותק, גם אחרי סגירה של התוכנה. הלשונית – כל עוד היא בזיכרון @type {Map<string, any>} */
const waiting = new Map()
/** @type {Map<string, any>} */
const queue = new Map()
/** @type {Promise<void> | null} */
let running = null

function remember() {
  try {
    if (waiting.size) ls.setItem(WAITING, JSON.stringify([...waiting.keys()]))
    else ls.removeItem(WAITING)
  } catch (e) {
    console.warn('folder copies', e)
  }
}
const revisionOf = tab => tab.revision || 0
const needed = tab => !tab.placeholder && (waiting.has(tab.docId) || revisionOf(tab) !== (copied.get(tab) ?? 0))

/** שואל את המפעיל אם התיקייה מחוברת, והאם זאת התיקייה שנבחרה */
export async function checkFolder() {
  const { state, dir, last, sameDrive } = await api('/api/backup/state', {})
  Object.assign(folderCopy, { state, dir, last, sameDrive })
  if (state === 'off' && waiting.size) {
    waiting.clear()
    remember()
  }
  events.emit('folder-copy')
  return state
}

/** @param {any} error @returns {Promise<void>} */
async function failed(error) {
  console.warn('folder copy failed', error)
  if (error.status === 409) return void (await checkFolder())
  folderCopy.state = error.status === 507 ? 'full' : error.status === 423 ? 'denied' : 'failed'
  events.emit('folder-copy')
}

/** מוחק עותקים ישנים לפי הכלל של הגיבויים שבמחשב. רק של החיבור הזה, ורק מה שנכתב מהמחשב הזה @param {string} doc */
async function thin(doc) {
  const { files } = await api('/api/backup/list', { doc })
  const mine = files
    .filter(f => f.doc === doc)
    .map(f => ({ file: f.file, time: f.mtime }))
    .sort((a, b) => a.time - b.time)
  const extra = surplusVersions(mine).map(v => v.file)
  if (extra.length) await api('/api/backup/drop', { doc, files: extra })
}

/** @param {string} doc @param {string} title @param {string} ext @param {Blob} blob */
async function write(doc, title, ext, blob) {
  await api('/api/backup/write', { doc, title, ext, b64: await blobToB64(blob) })
  folderCopy.state = 'ok'
  folderCopy.last = Date.now()
  folderCopy.locked.delete(doc)
  if (waiting.delete(doc)) remember()
  // עותק ישן שלא נמחק עכשיו יימחק בפעם הבאה. העותק החדש כבר נכתב
  await thin(doc).catch(e => console.warn('folder copies', e))
}

/** @param {any} tab */
async function copyTab(tab) {
  if (tab === docState.tab) tab.state = docState.view.state
  const revision = revisionOf(tab),
    { docId, meta } = tab
  // אף פעם לא נכתב עותק גלוי של קובץ מוגן
  if (tab.locked && !tab.lock) return void folderCopy.locked.set(docId, meta.title)
  const { blob } = await payloadFor(tab, !!meta.word, true)
  await write(docId, meta.title, meta.word ? '.docx' : ownExt(meta), blob)
  copied.set(tab, revision)
  everCopied.add(docId)
}

/** חיבור סגור שהעותק שלו לא נכתב בהפעלה הקודמת: מהטיוטה שלו @param {string} doc */
async function copyDraft(doc) {
  const draft = await latestDraft(doc)
  const meta = draft && JSON.parse(draft.json).meta
  if (!draft) {
    waiting.delete(doc)
    remember()
  } else if (draft.locked) folderCopy.locked.set(doc, draft.title)
  // מסמך Word נבנה רק כשהוא פתוח. הוא ממשיך לחכות, והעותק נכתב כשפותחים אותו
  else if (!meta.word) await write(doc, draft.title, ownExt(meta), new Blob([draft.json]))
}

async function work() {
  for (;;) {
    const [entry] = queue
    if (!entry) return
    const [doc, tab] = entry
    queue.delete(doc)
    waiting.set(doc, tab)
    remember()
    try {
      await (tab ? copyTab(tab) : copyDraft(doc))
    } catch (e) {
      await failed(e).catch(err => console.warn('folder copies', err))
      if (!FOLDER_ERRORS.includes(e.status)) continue // תקלה בחיבור אחד לא מונעת את האחרים
      for (const [id, t] of queue) waiting.set(id, t)
      queue.clear()
      remember()
      return
    }
  }
}
function run() {
  running ??= work().finally(() => {
    running = null
    events.emit('folder-copy')
    if (queue.size) run()
  })
  return running
}

/** @param {any} tab */
export function copyToFolder(tab) {
  if (folderCopy.state === 'off' || !needed(tab)) return
  queue.set(tab.docId, tab)
  run()
}

/** הכונן חובר, או שהתפנה בו מקום: כותבים את העותק האחרון של כל מי שמחכה */
export async function retryCopies() {
  await running
  if (!waiting.size || (await checkFolder()) !== 'ok') return
  for (const [doc, tab] of waiting) queue.set(doc, docState.tabs.find(t => t.docId === doc) || tab)
  await run()
}

/** העותקים של החיבור שנפתחים בלי סיסמה. נכשל כשהתיקייה לא מחוברת. unknown – כמה עוד לא ירדו מהענן, ולא ידוע אם הם מוגנים
 * @param {string} doc @returns {Promise<{ open: { file: string }[], unknown: number }>} */
export async function openCopies(doc) {
  await running // עותק שהתחיל להיכתב לפני שנקבעה הסיסמה
  return sortCopies((await api('/api/backup/list', { doc })).files)
}
/** @param {any[]} files */
export const sortCopies = files => ({
  open: files.filter(f => !f.locked && !f.unknown),
  unknown: files.filter(f => f.unknown).length
})

/** מוחק את העותקים שנפתחים בלי סיסמה, ורק אחרי שעותק מוגן נכתב. left – אלה שאי אפשר למחוק מכאן
 * @param {any} tab @returns {Promise<{ gone: number, left: number } | null>} ‎null – העותק המוגן לא נכתב, ודבר לא נמחק */
export async function dropOpenCopies(tab) {
  const doc = tab.docId
  await running
  if (!tab.lock || (await checkFolder()) !== 'ok') return null
  queue.set(doc, tab)
  await run()
  if (waiting.has(doc)) return null
  const files = (await openCopies(doc)).open.map(f => f.file)
  const { dropped } = await api('/api/backup/drop', { doc, files })
  return { gone: dropped.length, left: files.length - dropped.length }
}

export const waitingCopies = () => waiting.size

/** עותק עכשיו, של כל החיבורים הפתוחים שהשתנו ושל מי שמחכה */
export async function copyAllNow() {
  if ((await checkFolder()) !== 'ok') return
  for (const tab of docState.tabs)
    if (!tab.placeholder && (needed(tab) || !everCopied.has(tab.docId))) queue.set(tab.docId, tab)
  await run()
  await retryCopies()
}

/** נבחרה תיקייה: כל החיבורים הפתוחים נכתבים בה מיד */
export async function changeFolder() {
  everCopied.clear()
  folderCopy.locked.clear()
  await copyAllNow()
}

export async function stopCopies() {
  await api('/api/backup/off', {})
  await checkFolder()
}

/** לפני יציאה מהתוכנה. מה שלא הספיק להיכתב נרשם, ונכתב בהפעלה הבאה */
export async function copiesBeforeExit() {
  if (folderCopy.state === 'off') return
  for (const tab of docState.tabs)
    if (needed(tab)) {
      waiting.set(tab.docId, tab)
      queue.set(tab.docId, tab)
    }
  if (!queue.size && !running) return
  remember()
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer
  await Promise.race([run(), new Promise(resolve => (timer = setTimeout(resolve, copyTiming.exit)))])
  clearTimeout(timer)
}

/** @param {typeof diskApi} [through] */
export async function startFolderCopies(through = diskApi) {
  api = through
  try {
    for (const doc of JSON.parse(ls.getItem(WAITING) || '[]')) waiting.set(doc, null)
  } catch (e) {
    console.warn('folder copies', e)
  }
  const stop = [events.on('auto-version', copyToFolder), events.on('tab-closed', copyToFolder)]
  const timer = setInterval(() => retryCopies().catch(e => console.warn('folder copies', e)), copyTiming.retry)
  await checkFolder().catch(e => console.warn('folder copies', e))
  await retryCopies().catch(e => console.warn('folder copies', e))
  return () => {
    clearInterval(timer)
    for (const off of stop) off()
  }
}
