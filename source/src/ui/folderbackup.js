// @ts-check
// עותק נוסף בתיקייה (io/foldercopy.js): השורה בהגדרות, ההודעות, והשחזור מהעותקים
import { docState } from '../ctx/doc.js'
import { events } from '../ctx/events.js'
import { services } from '../ctx/services.js'
import { b64ToBytes, disk, diskApi, ls } from '../io/disk.js'
import {
  changeFolder,
  checkFolder,
  copyAllNow,
  dropOpenCopies,
  folderCopy,
  openCopies,
  retryCopies,
  sortCopies,
  waitingCopies,
  stopCopies
} from '../io/foldercopy.js'
import { parseFile } from '../io/storage.js'
import { unlockFile } from '../io/fileops/filepassword.js'
import { openVersion, openWord } from '../io/fileops/open.js'
import { el } from '../util.js'
import { row } from './dialogs/controls.js'
import { confirmDlg, dialog, toast } from './dom.js'

const DAY = 24 * 3600000,
  ALERT = 'folder-copy',
  TOLD = 'ky-folder-told', // היום שבו הוצגה ההודעה על הכונן
  SINCE = 'ky-folder-since' // מתי התחילו לעבוד כאן, ואחרי התזכורת האחת: done

/** @returns {{ choose: (view?: boolean) => Promise<boolean>, show: () => Promise<unknown> } | undefined} */
const host = () => /** @type {any} */ (window).roshemFolder

/** @param {number} time */
function when(time) {
  const at = new Date(time),
    clock = at.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })
  return (at.toDateString() === new Date().toDateString() ? 'היום' : at.toLocaleDateString('he-IL')) + ', ' + clock
}

/** @returns {Promise<boolean>} */
export async function chooseFolder() {
  try {
    if (!(await host()?.choose())) return false
  } catch (e) {
    console.warn('folder copies', e)
    toast('לא ניתן לכתוב בתיקייה הזאת. בחרו תיקייה אחרת.')
    return false
  }
  services.clearAlert?.(ALERT)
  await changeFolder()
  return true
}

const PROBLEMS = {
  missing: 'הכונן של העותקים לא מחובר. העותק ייכתב כשהוא יחובר.',
  other: 'בתיקייה שנבחרה אין סימון של רושם, ואולי זה כונן אחר. לא נכתב בה דבר.',
  full: 'אין מקום בכונן של העותקים.',
  denied: 'אין הרשאה לכתוב בתיקייה של העותקים, או שקובץ בה נעול.',
  failed: 'כתיבת העותק לתיקייה נכשלה.'
}

// ---------- השורה בהגדרות ----------
export function folderRow() {
  const box = el('div', { class: 'folder-copy' })
  const button = (label, onclick) => el('button', { type: 'button', class: 'btn sm', onclick }, label)
  const note = text => el('div', { class: 'hint' }, text)
  const draw = () => {
    const { state, dir, last, sameDrive, locked } = folderCopy
    if (!disk.on || !host()) {
      box.replaceChildren(
        el('button', { type: 'button', class: 'btn sm', disabled: true }, 'בחירת תיקייה…'),
        note('רק בתוכנה המותקנת. לדפדפן אין הרשאה קבועה לתיקייה.')
      )
      return
    }
    if (state === 'off') {
      box.replaceChildren(
        button('בחירת תיקייה…', chooseFolder),
        note(
          'כבוי. תיקייה בכונן אחר, בכונן נייד או בתיקייה שמסתנכרנת עם ענן. כל חיבור שעובדים עליו נשמר בה גם כקובץ רגיל.'
        )
      )
      return
    }
    const waits = waitingCopies()
    box.replaceChildren(
      el('div', { class: 'folder-path', dir: 'ltr', translate: 'no' }, dir),
      note(last ? 'העותק האחרון: ' + when(last) : 'עוד לא נכתב עותק.'),
      ...(PROBLEMS[state] ? [el('div', { class: 'hint warn' }, PROBLEMS[state])] : []),
      ...(waits ? [note(waits === 1 ? 'חיבור אחד מחכה לעותק.' : waits + ' חיבורים מחכים לעותק.')] : []),
      ...(locked.size
        ? [note('בלי עותק, עד שתוזן הסיסמה שלהם: ' + [...locked.values()].map(t => `"${t}"`).join(', '))]
        : []),
      ...(sameDrive ? [note('התיקייה באותו כונן של הטיוטות, ולכן היא לא מגינה מפני תקלה בכונן.')] : []),
      el(
        'div',
        { class: 'folder-acts' },
        button('עותק עכשיו', async () => {
          await copyAllNow()
          if (folderCopy.state === 'ok') toast('העותקים נכתבו.')
        }),
        button('פתיחת התיקייה', () =>
          host()
            ?.show()
            .catch(() => toast(PROBLEMS.missing))
        ),
        button('החלפת תיקייה…', chooseFolder),
        button('כיבוי', async () => {
          if (await confirmDlg('עותק נוסף בתיקייה', 'להפסיק לכתוב עותקים? העותקים שבתיקייה יישארו.', 'כיבוי'))
            await stopCopies()
        })
      )
    )
  }
  draw()
  if (disk.on && host()) checkFolder().catch(e => console.warn('folder copies', e))
  const off = events.on('folder-copy', () => (box.isConnected ? draw() : off()))
  return row('עותק נוסף בתיקייה', box, 'me')
}

// ---------- הודעות ----------
function tell() {
  const { state } = folderCopy
  events.emit('folder-late', copiesLate())
  if (!PROBLEMS[state]) return services.clearAlert?.(ALERT)
  if (!waitingCopies()) return
  // פעם ביום: מי שעובד בלי הכונן יודע שהוא לא מחובר
  const today = state + ' ' + new Date().toDateString()
  if (ls.getItem(TOLD) === today) return
  ls.setItem(TOLD, today)
  services.alert?.(
    ALERT,
    PROBLEMS[state],
    state === 'missing'
      ? []
      : [
          { label: 'ניסיון חוזר', run: retryCopies },
          { label: 'בחירת תיקייה…', run: chooseFolder }
        ],
    { tab: null }
  )
}

/** תזכורת אחת, אחרי חודש של עבודה בלי עותק נוסף */
function remindOnce() {
  const since = ls.getItem(SINCE)
  if (since === 'done') return
  if (folderCopy.state !== 'off') return ls.setItem(SINCE, 'done')
  if (!since) return ls.setItem(SINCE, String(Date.now()))
  if (Date.now() - +since < 30 * DAY) return
  ls.setItem(SINCE, 'done')
  services.alert?.(
    'folder-copy-offer',
    'החיבורים והגיבויים נשמרים רק במחשב הזה. אפשר לשמור עותק נוסף, מעצמו, בתיקייה או בכונן אחר. האפשרות נמצאת בהגדרות, ליד השמירה.',
    [{ label: 'בחירת תיקייה…', run: chooseFolder }],
    { tab: null, kind: 'info' }
  )
}

/** שבוע בלי עותק, גם אם ההודעה נסגרה */
const copiesLate = () =>
  folderCopy.state !== 'off' && waitingCopies() > 0 && folderCopy.last > 0 && Date.now() - folderCopy.last > 7 * DAY

export function startFolderNotices() {
  if (!host()) return
  events.on('folder-copy', tell)
  events.on('password-set', tellOpenCopies)
  tell()
  remindOnce()
}

// ---------- עותקים מלפני הסיסמה ----------
/** @param {any} tab */
async function removeOpenCopies(tab) {
  let done
  try {
    done = await dropOpenCopies(tab)
  } catch (e) {
    console.warn('folder copies', e)
  }
  if (!done)
    return toast('העותקים לא נמחקו, כי לא נכתב עותק חדש עם הסיסמה. אפשר לנסות שוב בהיסטוריית החיבור.', [], 9000)
  if (!done.left) return toast('נכתב עותק עם הסיסמה, והעותקים שבלי סיסמה נמחקו.')
  toast(
    'חלק מהעותקים שבלי סיסמה לא נמחקו: הם נעולים, או שונו, או נכתבו במחשב אחר. אפשר למחוק אותם בתיקייה.',
    [{ label: 'פתיחת התיקייה', run: () => host()?.show() }],
    15000
  )
}

/** @param {number} unknown עותקים שאינם נמחקים עם האחרים */
const unknownText = unknown =>
  unknown === 1
    ? 'עותק אחד עוד לא ירד מהענן, ולא ידוע אם הוא מוגן. הוא יישאר בתיקייה.'
    : unknown + ' עותקים עוד לא ירדו מהענן, ולא ידוע אם הם מוגנים. הם יישארו בתיקייה.'

/** @param {any} tab @param {number} count @param {number} unknown */
function askOpenCopies(tab, count, unknown) {
  /** @type {HTMLElement[]} */
  const keep = []
  const d = dialog({
    title: 'עותקים בלי סיסמה',
    size: 'small',
    focus: () => keep[0],
    body: el(
      'div',
      { style: { lineHeight: 1.6 } },
      el(
        'p',
        {},
        count === 1
          ? 'בתיקייה של העותקים יש עותק אחד של החיבור שנפתח בלי סיסמה.'
          : 'בתיקייה של העותקים יש ' + count + ' עותקים של החיבור שנפתחים בלי סיסמה.'
      ),
      ...(unknown ? [el('p', {}, unknownText(unknown))] : []),
      el('p', {}, 'אפשר להשאיר אותם, או למחוק אותם. לפני המחיקה ייכתב עותק חדש עם הסיסמה. אי אפשר לבטל את המחיקה.')
    ),
    buttons: [
      { label: 'השארת העותקים', cls: 'pri' },
      { label: 'מחיקת העותקים', cls: 'danger', click: () => void removeOpenCopies(tab) }
    ]
  })
  keep.push(.../** @type {NodeListOf<HTMLElement>} */ (d.box.querySelectorAll('.dlg-foot .pri')))
}

/** נקבעה סיסמה: העותקים הקודמים נשארים כמו שהם, ורק המשתמש בוחר אם למחוק אותם @param {any} tab */
async function tellOpenCopies(tab) {
  if (folderCopy.state === 'off') return
  try {
    const { open, unknown } = await openCopies(tab.docId)
    if (open.length) askOpenCopies(tab, open.length, unknown)
    else if (unknown) toast(unknownText(unknown), [], 15000)
  } catch (e) {
    console.warn('folder copies', e)
    toast(
      'התיקייה של העותקים לא מחוברת. אם יש בה עותקים קודמים של החיבור, הם נשארו בלי סיסמה. כשהיא תחובר אפשר למחוק אותם בהיסטוריית החיבור.',
      [],
      15000
    )
  }
}

// ---------- שחזור ----------
/** @typedef {{ file: string, mtime: number, size: number, doc?: string, cloud?: boolean }} Copy */

/** העותק נפתח כחיבור חדש, והחיבור הפתוח לא נדרס @param {Copy} copy @param {boolean} view */
async function openCopy(copy, view) {
  const { name, b64 } = await diskApi('/api/backup/read', { file: copy.file, view }),
    bytes = b64ToBytes(b64)
  const title = copy.file.split('/')[0].replace(/ – [0-9a-f]{8}$/, '')
  if (/\.docx$/i.test(name)) return openWord(new File([bytes], title + '.docx'))
  const unlocked = await unlockFile(new TextDecoder().decode(bytes), title)
  if (!unlocked) return
  parseFile(unlocked.text) // קובץ פגום נעצר כאן, לפני שנפתחת לשונית
  await openVersion({ json: unlocked.text, time: copy.mtime }, false)
  // העותק של קובץ מוגן נשאר מוגן
  if (unlocked.lock && docState.tab) Object.assign(docState.tab, { locked: true, lock: unlocked.lock })
}

const openButton = (copy, view, done) =>
  el(
    'button',
    {
      type: 'button',
      class: 'btn sm',
      onclick: async e => {
        e.target.disabled = true
        try {
          await openCopy(copy, view)
          done()
        } catch (error) {
          console.warn('folder copy', error)
          toast('העותק לא נפתח: ' + error.message)
        } finally {
          e.target.disabled = false
        }
      }
    },
    'פתיחה כחיבור חדש'
  )
const sizeText = size => Math.max(1, Math.round(size / 1024)) + 'KB'

/** העותקים של החיבור הפתוח, בחלון הגרסאות @param {() => void} close */
export function copiesSection(close) {
  const box = el('div')
  if (!disk.on || folderCopy.state === 'off') return box
  const tab = docState.tab
  diskApi('/api/backup/list', { doc: tab.docId }).then(
    ({ files }) => {
      if (!files.length) return
      box.append(
        el('h4', {}, 'עותקים בתיקייה'),
        el(
          'table',
          { class: 'tbl' },
          ...files
            .sort((a, b) => b.mtime - a.mtime)
            .map(f =>
              el(
                'tr',
                {},
                el('td', {}, new Date(f.mtime).toLocaleString('he-IL')),
                el('td', { dir: 'ltr' }, sizeText(f.size)),
                el('td', {}, openButton(f, false, close))
              )
            )
        )
      )
      const {
        open: { length: open },
        unknown
      } = sortCopies(files)
      if (!tab.lock) return
      if (unknown) box.append(el('div', { class: 'hint' }, unknownText(unknown)))
      if (!open) return
      box.append(
        el(
          'button',
          {
            type: 'button',
            class: 'btn sm',
            onclick: () => {
              close()
              askOpenCopies(tab, open, unknown)
            }
          },
          'מחיקת עותקים בלי סיסמה…'
        )
      )
    },
    () => box.append(el('div', { class: 'hint' }, 'התיקייה של העותקים לא מחוברת.'))
  )
  return box
}

/** "שחזור גיבוי" מתיקייה: גם במחשב חדש, ובלי להדליק בו את העותקים */
export async function restoreFromFolder() {
  /** @type {Copy[]} */
  let files
  try {
    if (!(await host()?.choose(true))) return
    files = (await diskApi('/api/backup/list', { view: true })).files
  } catch (e) {
    console.warn('folder copies', e)
    toast('לא נמצאו בתיקייה הזאת עותקים של רושם.')
    return
  }
  /** העותק האחרון של כל חיבור @type {Map<string, Copy>} */
  const last = new Map()
  for (const f of files) {
    const folder = f.file.split('/')[0]
    if (!last.has(folder) || /** @type {Copy} */ (last.get(folder)).mtime < f.mtime) last.set(folder, f)
  }
  dialog({
    title: 'שחזור מתיקייה של עותקים',
    size: 'mid',
    body: el(
      'div',
      {},
      el('div', { class: 'hint' }, 'העותק האחרון של כל חיבור. הוא נפתח כחיבור חדש, ומה שבמחשב לא נדרס.'),
      last.size
        ? el(
            'table',
            { class: 'tbl' },
            ...[...last]
              .sort(([, a], [, b]) => b.mtime - a.mtime)
              .map(([folder, f]) =>
                el(
                  'tr',
                  {},
                  el('td', { style: { fontWeight: 600 }, translate: 'no' }, folder.replace(/ – [0-9a-f]{8}$/, '')),
                  el('td', {}, new Date(f.mtime).toLocaleString('he-IL')),
                  el('td', { dir: 'ltr' }, sizeText(f.size)),
                  el(
                    'td',
                    {},
                    openButton(f, true, () => toast('העותק נפתח בלשונית חדשה.'))
                  )
                )
              )
          )
        : el('div', { class: 'ol-empty' }, 'אין בתיקייה עותקים.')
    ),
    buttons: [{ label: 'סגירה' }]
  })
}
