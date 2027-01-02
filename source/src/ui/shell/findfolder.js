// @ts-check
// חיפוש בכל קובצי Word ורושם שבתיקייה של החיבור ובתיקיות שבתוכה, ופתיחה של תוצאה.
// הקבצים נקראים דרך המפעיל (windows-exe-go/folder.go), אחד אחרי השני, כדי שהחלון יגיב והחיפוש ייעצר באמצע.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { disk, diskApi, DiskHandle } from '../../io/disk.js'
import { parseFile, FileError } from '../../io/storage.js'
import { readDocx } from '../../io/docx.js'
import { sealedFile } from '../../io/sealed/read.js'
import { openFile, switchTab } from '../../io/fileops.js'
import { wordMeta, labelDoc } from '../../word/wordmode.js'

/** @typedef {{ path: string, name: string, dir: string, mtime: number, size: number, skip?: string }} FolderFile */
/** @typedef {{ doc: any, meta: any, problem?: string }} Parsed */

export const FOLDER = 'folder'
const SKIPPED = {
  link: 'קישור, והחיפוש לא נכנס לקישורים',
  cloud: 'נמצא רק בענן, וצריך לפתוח אותו פעם אחת כדי שיירד למחשב',
  denied: 'אין גישה'
}
const MOST_BYTES = 32 * 1024 * 1024, // כמו בפתיחה של מסמך Word
  KEPT_BYTES = 24 * 1024 * 1024,
  ROWS_PER_FILE = 60,
  MOST_ROWS = 1500

/** רק בתוכנה המותקנת, וכשהחיבור הנוכחי הוא קובץ במחשב */
export const hasFolder = () => !!(disk.on && docState.tab?.handle?.disk)

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase()
const tabOf = path => docState.tabs.find(t => t.handle?.disk && same(t.handle.path, path))

// אחרי פתיחה של תוצאה מתיקייה פנימית ממשיכים לחפש בתיקייה שבה התחיל החיפוש
let started = { file: '', dir: '' }
function anchor() {
  const path = docState.tab.handle.path,
    inside =
      started.dir &&
      /[\\/]/.test(path.charAt(started.dir.length)) &&
      same(path.slice(0, started.dir.length), started.dir)
  return inside ? started.file : path
}

// המסמכים שנקראו, כדי שכל אות שמוסיפים לחיפוש לא תקרא את התיקייה מחדש. הישנים יוצאים ראשונים
/** @type {Map<string, { parsed: Parsed, size: number }>} */
const kept = new Map()
let keptBytes = 0
function keep(key, parsed, size) {
  kept.set(key, { parsed, size })
  keptBytes += size
  for (const [k, v] of kept) {
    if (keptBytes <= KEPT_BYTES) break
    kept.delete(k)
    keptBytes -= v.size
  }
}

/** @param {string} name @param {Uint8Array<ArrayBuffer>} bytes @returns {Promise<Parsed>} */
export async function parseBytes(name, bytes) {
  try {
    if (/\.docx$/i.test(name)) {
      if (sealedFile(bytes)) return { doc: null, meta: null, problem: 'הקובץ מוגן בסיסמה' }
      // כמו בפתיחה במצב Word, כדי שמקום התוצאה יהיה אותו מקום אחרי הפתיחה
      const result = await readDocx(bytes.buffer, { word: true }),
        meta = wordMeta(result.title || name.replace(/\.docx$/i, ''), result)
      return { doc: labelDoc(result.doc, meta), meta }
    }
    const { doc, meta } = parseFile(new TextDecoder().decode(bytes))
    return { doc, meta }
  } catch (e) {
    return { doc: null, meta: null, problem: e instanceof FileError ? e.message : 'הקובץ פגום' }
  }
}

/** @param {string} from @param {FolderFile} file @returns {Promise<Parsed>} */
async function readOne(from, file) {
  if (file.skip) return { doc: null, meta: null, problem: SKIPPED[file.skip] || 'אין גישה' }
  if (file.size > MOST_BYTES) return { doc: null, meta: null, problem: 'הקובץ גדול מדי' }
  const key = [file.path, file.mtime, file.size].join('|'),
    had = kept.get(key)
  if (had) return had.parsed
  let bytes
  try {
    const { b64 } = await diskApi('/api/folder/read', { path: from, file: file.path })
    bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
  } catch {
    return { doc: null, meta: null, problem: 'אין גישה לקובץ' } // לא נשמר: בחיפוש הבא ייתכן שיש
  }
  const parsed = await parseBytes(file.name, bytes)
  keep(key, parsed, file.size)
  return parsed
}

const many = (n, one, word) => (n === 1 ? one : n + ' ' + word)
const breathe = () => new Promise(done => setTimeout(done))

/** @param {any} bar חלון החיפוש @param {(hit: any) => HTMLElement} row שורה של תוצאה */
export async function searchFolder(bar, row) {
  const token = ++bar.multiToken,
    q = bar.q.value,
    o = bar.o,
    { count, res } = bar,
    going = () => token === bar.multiToken
  bar.mark([], -1)
  res.replaceChildren()
  count.textContent = ''
  // בלי מה לחפש לא קוראים את כל התיקייה
  if (!q && !bar.searchesFormat()) return

  const from = anchor()
  let list
  count.textContent = 'מחפש בתיקייה…'
  try {
    list = await diskApi('/api/folder/list', { path: from })
  } catch (e) {
    services.logError?.(e, 'find: תיקייה')
    if (going()) count.textContent = 'לא ניתן לקרוא את התיקייה'
    return
  }
  if (!going()) return
  started = { file: from, dir: list.dir }

  /** @type {FolderFile[]} */
  const files = list.files
  const skipped = []
  let total = 0,
    found = 0,
    rows = 0,
    done = 0
  const sum = () =>
    total ? `${many(total, 'תוצאה אחת', 'תוצאות')} ${found === 1 ? 'בקובץ אחד' : `ב־${found} קבצים`}` : 'לא נמצא'
  const stop = el('button', { type: 'button', class: 'btn sm fstop' }, 'עצירה')
  const end = (stopped = false) => {
    bar.multiToken++
    stop.remove()
    count.textContent = sum() + (stopped ? ` · נעצר אחרי ${done} מתוך ${files.length} קבצים` : '')
    if (skipped.length)
      res.append(
        el('div', { class: 'fgroup' }, 'לא נבדקו · ' + skipped.length),
        ...skipped.map(([name, why]) => el('div', { class: 'fmore' }, el('bdi', {}, name), ' – ' + why))
      )
    if (list.more) res.append(el('div', { class: 'fmore' }, 'יש בתיקייה עוד קבצים. נבדקו רק הראשונים.'))
  }
  stop.onclick = () => going() && end(true)
  res.append(stop)

  for (const file of files) {
    count.textContent = `נבדקו ${done} מתוך ${files.length} קבצים · ${many(total, 'תוצאה אחת', 'תוצאות')}`
    await breathe()
    if (!going()) return
    // חיבור פתוח נבדק כמו שהוא עכשיו, גם אם השינויים עוד לא נשמרו
    const tab = tabOf(file.path)
    const { doc, meta, problem } = tab
      ? { doc: tab === docState.tab ? docState.view.state.doc : tab.state.doc, meta: tab.meta, problem: '' }
      : await readOne(from, file)
    if (!going()) return
    done++
    const hits = problem ? [] : bar.trySearch(doc, q, o, meta),
      why = problem || bar.stopped
    if (why) skipped.push([file.name, why])
    if (!hits.length) continue
    found++
    total += hits.length
    const place = file.dir ? [el('small', {}, ' · ' + file.dir)] : []
    res.append(
      el('div', { class: 'fgroup', title: file.path }, el('bdi', {}, file.name), ' · ' + hits.length, ...place)
    )
    // גם בתיקייה עם אלפי תוצאות רואים משהו מכל קובץ, והרשימה לא נעשית כבדה
    const shown = hits.slice(0, rows < MOST_ROWS ? ROWS_PER_FILE : 1)
    rows += shown.length
    shown.forEach((hit, i) => {
      const line = row(hit)
      line.onclick = () => openHit(bar, from, file, i)
      res.append(line)
    })
    if (hits.length > shown.length)
      res.append(el('div', { class: 'fmore' }, 'ועוד ' + (hits.length - shown.length) + ' תוצאות בקובץ זה'))
  }
  end()
}

/** @param {any} bar @param {string} from @param {FolderFile} file @param {number} i */
async function openHit(bar, from, file, i) {
  const tab = tabOf(file.path)
  if (tab) {
    if (tab !== docState.tab) switchTab(tab)
  } else {
    try {
      await diskApi('/api/folder/open', { path: from, file: file.path })
      const handle = new DiskHandle(file.path, file.name)
      await openFile(await handle.getFile(), handle)
    } catch (e) {
      services.logError?.(e, 'find: פתיחה מהתיקייה')
      services.toast('לא ניתן לפתוח את הקובץ: ' + file.name + '. ייתכן שהוא הועבר או נמחק.')
      return
    }
  }
  // קובץ שנפתח קודם בתצוגה מקדימה, או שלא נפתח, עדיין לא החיבור הנוכחי
  if (docState.tab === tabOf(file.path)) bar.showHit(i)
}
