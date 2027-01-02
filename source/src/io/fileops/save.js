// @ts-check
// שמירה: שמירה, שמירה בשם, שמירה אוטומטית, שמירה ל־docx
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { parseFile, store, canFS, writeHandle, writeVerified, downloadBlob } from '../storage.js'
import { askChoice } from './choice.js'
import { textStamp } from '../../util.js'
import { toast } from '../../ui/dom.js'
import { writeWordDocx } from '../../word/wordmode.js'
import { FSA, ownExt, safeName } from './picker.js'
import { knowStamp, saveDraft } from './drafts.js'
import { tabJSONLater } from './draftjson.js'
import { slicer, textFile } from './slices.js'
import { noteRecent } from './recent.js'
import { NEW_TITLE } from '../../doc/model.js'

import { sameTarget, reserveTarget } from './target.js'
import { inspectFile, sha256, sameBytes, unchanged } from './content.js'
import { lockText, lockedFile } from '../filelock.js'
import { sealDocx } from '../sealed/write.js'
import { lockedMessage } from './inuse.js'
import { plainOf, restoreLock } from './filepassword.js'

// הודעת כישלון שמירה ברורה. 423 = הקובץ נעול (פתוח ב־Word או בתוכנה אחרת, או מוגן מפני כתיבה) – windows-exe-go/server.go
// התראת שמירה לכל לשונית (פס קבוע מעל המסמך), ונסגרת כשהשמירה מצליחה
const saveAlert = (tab, msg, actions) =>
  services.alert ? services.alert('save:' + tab.docId, msg, actions, { tab }) : toast(msg, actions, 12000)
const saveOk = tab => services.clearAlert?.('save:' + tab.docId)

export function saveError(e) {
  if (e && e.status === 423)
    return 'הקובץ כנראה פתוח בתוכנה אחרת (למשל Word), ולכן אי אפשר לשמור עליו מכאן. סגרו אותו שם ונסו שוב, או שמרו בשם אחר.'
  return 'השמירה לקובץ נכשלה: ' + (e?.message || e)
}

/** @typedef {'file'|'download'|null|undefined} SaveResult */
/** @typedef {{quiet?:boolean,as?:boolean,copy?:boolean}} SaveOptions */

export function save() {
  return saveCurrent(docState.tab)
}
export function saveAs() {
  return saveCurrent(docState.tab, { as: true })
}

export async function autoSaveAll() {
  for (const tab of [...docState.tabs]) {
    if (!docState.tabs.includes(tab) || !tab.handle || !tab.dirty || tab.restoredDirty || saving.has(tab)) continue
    try {
      await saveCurrent(tab, { quiet: true })
    } catch (e) {
      console.warn('autosave', e)
    }
  }
}

// נעילה אחת לכל דרכי השמירה, כולל סגירה וקריאה ישירה.
export const saving = new WeakSet()
/** @param {object & Record<string,unknown>} tab @param {SaveOptions} opts @returns {Promise<SaveResult>} */
export async function saveCurrent(tab, opts = {}) {
  if (!tab || saving.has(tab)) {
    if (!opts.quiet) toast('שמירה כבר מתבצעת בחיבור הזה')
    return null
  }
  if (tab === docState.tab) editorHooks.openBox?.write()
  saving.add(tab)
  try {
    return await saveDocument(tab, opts)
  } finally {
    saving.delete(tab)
  }
}

const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const changedMessage = 'הקובץ השתנה מחוץ לרושם'
const unknownMessage = 'אין מידע מספיק כדי לבדוק אם הקובץ השתנה מאז הפתיחה'
const readMessage = 'לא ניתן לקרוא את הקובץ כדי לבדוק אם השתנה'

function conflict(tab, before, word) {
  if (word) {
    if (!tab.wordHash || !before.hash) return unknownMessage
    const stamp = tab.fileStamp
    return tab.wordHash !== before.hash ||
      (stamp && (stamp.size !== before.size || stamp.lastModified !== before.lastModified))
      ? changedMessage
      : null
  }
  if (tab.lastWritten != null) return before.text === tab.lastWritten ? null : changedMessage
  if (!tab.textSig) return unknownMessage
  return textStamp(before.text) === tab.textSig ? null : changedMessage
}

async function chooseTarget(name, ext, copy) {
  return FSA.showSaveFilePicker({
    suggestedName: copy ? name.replace(/\.(docx|ktav|alon)$/i, ' - עותק.$1') : name,
    types:
      ext === '.docx'
        ? [{ description: 'מסמך Word', accept: { [DOCX_TYPE]: [ext] } }]
        : [{ description: ext === '.alon' ? 'עלון רושם' : 'חיבור רושם', accept: { 'application/json': [ext] } }]
  })
}

function askOverwrite(target, reason) {
  return askChoice(
    reason === changedMessage ? reason : 'אי אפשר לאשר שהקובץ לא השתנה',
    reason + '. הקובץ ״' + target.name + '״ עלול להכיל שינויים שאינם בטיוטה. דריסה תחליף את תוכנו בעריכה הנוכחית.',
    [
      { label: 'שמירה כעותק נפרד', value: 'copy', cls: 'pri' },
      { label: 'דריסה בכל זאת', value: 'over', cls: 'danger' }
    ]
  )
}

/** הכתיבה היא בחלקים, בלי לעצור את ההקלדה @param {any} tab @param {boolean} word */
export async function payloadFor(tab, word) {
  if (!word) {
    const plain = await tabJSONLater(tab, tab.state, 1)
    const text = tab.locked ? await lockText(plain, tab.lock) : plain // קובץ מוגן בסיסמה (filepassword.js)
    return { text, ...(await textFile(text, 'application/json', slicer())), detail: '', hash: null, bytes: null }
  }
  const { bytes: plain, report } = await writeWordDocx(tab.state.doc, tab.meta, tab.wordPkg, { pause: slicer() }),
    bytes = tab.locked ? await sealDocx(plain, tab.lock) : plain
  const detail = report.rewritten
    ? ` (${report.kept} פסקאות נשמרו כמו במקור, ${report.rewritten} שנערכו נכתבו מחדש)`
    : ' (כל הפסקאות כמו במקור)'
  const blob = new Blob([bytes], { type: DOCX_TYPE })
  return { text: null, stamp: null, blob, detail, hash: await sha256(bytes), bytes }
}

// הורדה אינה כתיבה מאומתת: היעד המקורי והסימון "לא נשמר" נשארים.
/** @returns {Promise<'download'>} */
async function downloadCopy(tab, name, payload) {
  downloadBlob(name, payload.blob)
  tab.downloaded = true
  toast('העותק נשלח להורדה. בדקו את הורדות הדפדפן: ' + name, [], 7000)
  await saveDraft(tab)
  events.emit('tabs')
  return 'download'
}

/** השם החדש מוצג גם בכותרות של הדפים. זה לא שינוי שצריך לשמור, כי הוא כבר בקובץ */
function showTitle(tab) {
  tab.metaSnapshot = JSON.stringify(tab.meta)
  services.file?.setDocTitle(tab.meta.title)
  events.emit('meta')
  services.pv?.schedule()
}

/** @param {SaveOptions} opts @returns {Promise<SaveResult>} */
async function saveDocument(tab, opts) {
  const source = tab.handle,
    id = tab.docId,
    revision = tab.revision || 0,
    word = !!tab.meta.word
  const tracked = docState.tabs.includes(tab)
  const current = () =>
    tab.docId === id && tab.handle === source && (!tracked || docState.tabs.includes(tab)) && !!tab.meta.word === word
  // עלון ישן שנפתח מקובץ ‎.ktav נשאר בו בשמירה רגילה; רק "שמירה בשם" מציעה לו ‎.alon
  const ext = word ? '.docx' : !opts.as && /\.ktav$/i.test(tab.fileName || '') ? '.ktav' : ownExt(tab.meta)
  const name = word
    ? tab.wordFile || safeName(tab.meta.title) + ext
    : tab.fileName?.replace(/\.ktav$/i, ext) || safeName(tab.meta.title) + ext
  let target = !opts.as && (!word || /\.docx$/i.test(source?.name || '')) ? source : null
  if (!target && opts.quiet) return null
  // לשונית ששוחזרה: הסיסמה אינה בטיוטה, ובלעדיה הקובץ היה נשמר בלי ההצפנה שלו
  if (tab.locked && !tab.lock) {
    if (opts.quiet) {
      const actions = [{ label: 'הזנת הסיסמה', run: () => saveCurrent(tab) }]
      saveAlert(tab, 'הקובץ מוגן בסיסמה. לשמירה אליו צריך להזין אותה שוב. השינויים נשמרים בינתיים בטיוטה.', actions)
      return null
    }
    if (!(await restoreLock(tab)) || !current()) return null
  }
  if (tab === docState.tab) tab.state = docState.view.state
  let payload, release
  const naming = { title: '', written: false }
  const stop = async message => {
    if (current()) {
      /** @type {{label:string,close:boolean,run:()=>unknown}[]} */
      const actions = [{ label: 'שמירה בשם', close: false, run: () => saveCurrent(tab, { as: true, copy: true }) }]
      if (payload)
        actions.push({
          label: 'הורדת עותק',
          close: false,
          run: async () => {
            if (!current()) return
            if (tab === docState.tab) tab.state = docState.view.state
            try {
              const latest = await payloadFor(tab, word)
              if (current()) downloadBlob(name, latest.blob)
            } catch (e) {
              toast(saveError(e))
            }
          }
        })
      saveAlert(tab, message, actions)
      await saveDraft(tab)
    }
    return null
  }
  try {
    payload = await payloadFor(tab, word)
    if (!current()) return null
    // חיבור שנפתח כשהקובץ היה בשימוש מוצע לשמירה בשם אחר
    let copy = !!opts.copy || (!!tab.away && !source)
    // בחלון השמירה אפשר לבחור שוב את קובץ המקור – גם ב"שמירה בשם" מתייחסים אליו כמקור.
    for (;;) {
      const picked = !target
      if (picked) {
        if (!canFS() || !FSA.showSaveFilePicker) return await downloadCopy(tab, name, payload)
        target = await chooseTarget(name, ext, copy)
        if (!target || !current()) return null
      }
      const same = target === source ? true : await sameTarget(target, source)
      if (copy && same) return stop('נבחר הקובץ המקורי. לעותק נפרד בחרו קובץ אחר.')
      if (picked && !same) {
        for (const other of docState.tabs) {
          if (other !== tab && other.handle && (await sameTarget(target, other.handle)))
            return stop('הקובץ שנבחר פתוח בלשונית אחרת. בחרו שם אחר כדי לשמור את שני המסמכים.')
        }
        if (!current()) return null
      }
      let before = null,
        reason = null
      try {
        before = await inspectFile(target, word)
      } catch (e) {
        if (e.status === 423) return stop(await lockedMessage(target, saveError(e)))
        reason = readMessage
      }
      if (!current()) return null
      if (before) {
        if (copy && source && same === null && (before.size !== 0 || source.name === target.name))
          return stop('לא ניתן לוודא שהעותק נפרד מהמקור. בחרו שם קובץ חדש.')
        if (same) reason = conflict(tab, before, word)
        else if (before.size || before.text) reason = 'במיקום שנבחר כבר קיים קובץ'
      }
      if (reason) {
        if (opts.quiet)
          return stop(reason + '. השמירה האוטומטית נעצרה. אפשר לשמור עותק נפרד או לבחור כיצד להמשיך בשמירה ידנית.')
        const action = await askOverwrite(target, reason)
        if (!current() || !action) return null
        if (action === 'copy') {
          target = null
          copy = true
          continue
        }
        // אם הקריאה נכשלה – קודם מתאוששים ורק אז מחליפים. התמונה הזו שומרת רק על הכתיבה המאושרת הזו.
        if (!before) before = await inspectFile(target, word)
        if (copy && source && same === null) return stop('לא ניתן לוודא שהעותק נפרד מהמקור.')
      }
      if (!word && before.text) {
        if (picked && !same && !lockedFile(before.text) && parseFile(before.text).copyOnly)
          return stop('בקובץ היעד יש שדות שאינם נתמכים. בחרו שם אחר כדי לשמור על המקור.')
        const plain = opts.quiet ? null : await plainOf(before.text, tab.lock)
        if (plain)
          await store.addVersion(id, picked ? 'לפני החלפה בשמירה בשם' : 'תוכן הקובץ לפני שמירה', plain, 'beforeSave')
      }
      if (!current()) return null
      if (((target.disk || word) && !before.hash) || (word && !payload.hash))
        return stop('לא ניתן לחשב חתימת תוכן. בחרו הורדת עותק.')
      release = await reserveTarget(target)
      const check = async () => {
        if (!current() || !unchanged(before, await inspectFile(target, word), word) || !current())
          throw new Error(changedMessage)
      }
      // שמירה ראשונה של חיבור שלא נתנו לו שם: שם הקובץ הוא גם שם החיבור, והוא נכתב בקובץ עצמו
      if (picked && !word && !source && !tab.fileName && tab.meta.title === NEW_TITLE) {
        const title = target.name.replace(/\.(ktav|alon)$/i, '').trim()
        if (title && title !== NEW_TITLE) {
          tab.meta.title = naming.title = title
          payload = await payloadFor(tab, word)
        }
      }
      let stamp = null
      if (word) {
        const file = await writeVerified(target, payload.blob, before.hash, check, async file =>
          sameBytes(new Uint8Array(await file.arrayBuffer()), payload.bytes)
        )
        stamp = { lastModified: file.lastModified, size: file.size }
      } else await writeHandle(target, payload.text, before.hash, check, payload.blob)
      naming.written = true
      if (!current()) return null
      tab.handle = target
      if (tab.away && tab.away.mode !== 'merge') tab.away = null
      tab.fileName = target.name
      if (word) {
        tab.wordFile = target.name
        tab.fileStamp = stamp
        tab.wordHash = payload.hash
      } else {
        tab.lastWritten = payload.text
        tab.textSig = payload.stamp
        knowStamp(tab, payload.text, payload.stamp)
      }
      tab.downloaded = false
      tab.dirty = (tab.revision || 0) !== revision
      if (!tab.dirty) tab.restoredDirty = false
      tab.lastFileSave = new Date()
      if (opts.quiet) tab.lastAutoSave = tab.lastFileSave
      if (picked || word) noteRecent(tab)
      saveOk(tab)
      if (!opts.quiet) {
        const status = tab.dirty
          ? 'נשמרה גרסה של ' + target.name + '. יש שינויים חדשים שטרם נשמרו.'
          : (word ? 'נשמר כמסמך Word: ' : 'נשמר ואומת: ') + target.name + payload.detail
        toast(status, [], 7000)
      }
      if (naming.title && tab === docState.tab) showTitle(tab)
      await saveDraft(tab, true)
      events.emit('tabs')
      events.emit('saved')
      return 'file'
    }
  } catch (e) {
    if (e.name === 'AbortError') return null
    if (e.status === 423 && target) return stop(await lockedMessage(target, saveError(e)))
    return stop(e.status === 409 ? changedMessage : saveError(e))
  } finally {
    // הקובץ לא נכתב: החיבור עוד בלי שם
    if (naming.title && !naming.written && tab.meta.title === naming.title) tab.meta.title = NEW_TITLE
    release?.()
  }
}

export { askChoice }
