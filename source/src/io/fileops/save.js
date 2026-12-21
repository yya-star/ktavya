// @ts-check
// שמירה: שמירה, שמירה בשם, שמירה אוטומטית, שמירה ל־docx
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { serializeTab, parseFile, store, canFS, writeHandle, writeVerified, downloadBlob } from '../storage.js'
import { askChoice } from './choice.js'
import { textStamp } from '../../util.js'
import { toast } from '../../ui/dom.js'
import { writeWordDocx } from '../../word/wordmode.js'
import { FSA, safeName } from './picker.js'
import { saveDraft } from './drafts.js'
import { noteRecent } from './recent.js'

import { sameTarget, reserveTarget } from './target.js'
import { inspectFile, sha256, sameBytes, unchanged } from './content.js'
import { wantsDocx, docxPayload } from './nativedocx.js'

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

const WORD_TYPE = { description: 'מסמך Word', accept: { [DOCX_TYPE]: ['.docx'] } }
const KTAV_TYPE = { description: 'חיבור רושם', accept: { 'application/json': ['.ktav'] } }
// both – חיבור רושם (לא "מצב Word"): אפשר לבחור את שני הפורמטים, והנוכחי ראשון
async function chooseTarget(name, word, copy, both = false) {
  /** @type {any[]} */
  const types = word ? [WORD_TYPE] : [KTAV_TYPE]
  if (both) types.push(word ? KTAV_TYPE : WORD_TYPE)
  return FSA.showSaveFilePicker({
    suggestedName: copy ? name.replace(/\.(docx|ktav)$/i, ' - עותק.$1') : name,
    types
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

async function payloadFor(tab, word, docx) {
  if (docx) return docxPayload(tab)
  if (!word) {
    const text = JSON.stringify(serializeTab(tab), null, 1)
    return { text, blob: new Blob([text], { type: 'application/json' }), detail: '', hash: null, bytes: null }
  }
  const { bytes, report } = await writeWordDocx(tab.state.doc, tab.meta, tab.wordPkg)
  const detail = report.rewritten
    ? ` (${report.kept} פסקאות נשמרו כמו במקור, ${report.rewritten} שנערכו נכתבו מחדש)`
    : ' (כל הפסקאות כמו במקור)'
  const blob = new Blob([bytes], { type: DOCX_TYPE })
  return { text: null, blob, detail, hash: await sha256(bytes), bytes }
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

/** @param {SaveOptions} opts @returns {Promise<SaveResult>} */
async function saveDocument(tab, opts) {
  const source = tab.handle,
    id = tab.docId,
    revision = tab.revision || 0,
    word = !!tab.meta.word
  // חיבור רושם שנשמר כ־docx (nativedocx.js); קובץ בינרי – נבדק לפי חתימת תוכן, כמו מסמך Word.
  // ב"שמירה בשם" הפורמט נקבע לפי הקובץ שנבחר
  let docx = wantsDocx(tab),
    bin = word || docx
  const tracked = docState.tabs.includes(tab)
  const current = () =>
    tab.docId === id && tab.handle === source && (!tracked || docState.tabs.includes(tab)) && !!tab.meta.word === word
  const name = word
    ? tab.wordFile || safeName(tab.meta.title) + '.docx'
    : tab.fileName || safeName(tab.meta.title) + (docx ? '.docx' : '.ktav')
  let target = !opts.as && (!bin || /\.docx$/i.test(source?.name || '')) ? source : null
  if (!target && opts.quiet) return null
  if (tab === docState.tab) tab.state = docState.view.state
  let payload, release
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
              const latest = await payloadFor(tab, word, docx)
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
    payload = await payloadFor(tab, word, docx)
    if (!current()) return null
    let copy = !!opts.copy
    // בחלון השמירה אפשר לבחור שוב את קובץ המקור – גם ב"שמירה בשם" מתייחסים אליו כמקור.
    for (;;) {
      const picked = !target
      if (picked) {
        if (!canFS() || !FSA.showSaveFilePicker) return await downloadCopy(tab, name, payload)
        target = await chooseTarget(name, bin, copy, !word)
        if (!target || !current()) return null
        const asDocx = /\.docx$/i.test(target.name || '')
        if (!word && asDocx !== docx) {
          docx = asDocx
          bin = docx
          payload = await payloadFor(tab, word, docx)
          if (!current()) return null
        }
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
        before = await inspectFile(target, bin)
      } catch (e) {
        if (e.status === 423) return stop(saveError(e))
        reason = readMessage
      }
      if (!current()) return null
      if (before) {
        if (copy && source && same === null && (before.size !== 0 || source.name === target.name))
          return stop('לא ניתן לוודא שהעותק נפרד מהמקור. בחרו שם קובץ חדש.')
        if (same) reason = conflict(tab, before, bin)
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
        if (!before) before = await inspectFile(target, bin)
        if (copy && source && same === null) return stop('לא ניתן לוודא שהעותק נפרד מהמקור.')
      }
      if (!bin && before.text) {
        if (picked && !same) parseFile(before.text)
        if (!opts.quiet)
          await store.addVersion(
            id,
            picked ? 'לפני החלפה בשמירה בשם' : 'תוכן הקובץ לפני שמירה',
            before.text,
            'beforeSave'
          )
      }
      if (!current()) return null
      if (((target.disk || bin) && !before.hash) || (bin && !payload.hash))
        return stop('לא ניתן לחשב חתימת תוכן. בחרו הורדת עותק.')
      release = await reserveTarget(target)
      const check = async () => {
        if (!current() || !unchanged(before, await inspectFile(target, bin), bin) || !current())
          throw new Error(changedMessage)
      }
      let stamp = null
      if (bin) {
        const file = await writeVerified(target, payload.blob, before.hash, check, async file =>
          sameBytes(new Uint8Array(await file.arrayBuffer()), payload.bytes)
        )
        stamp = { lastModified: file.lastModified, size: file.size }
      } else await writeHandle(target, payload.text, before.hash, check)
      if (!current()) return null
      tab.handle = target
      tab.fileName = target.name
      if (bin) {
        if (word) tab.wordFile = target.name
        tab.fileStamp = stamp
        tab.wordHash = payload.hash
      } else {
        tab.lastWritten = payload.text
        tab.textSig = textStamp(payload.text)
      }
      tab.downloaded = false
      tab.dirty = (tab.revision || 0) !== revision
      if (!tab.dirty) tab.restoredDirty = false
      tab.lastFileSave = new Date()
      if (opts.quiet) tab.lastAutoSave = tab.lastFileSave
      if (picked || bin) noteRecent(tab)
      saveOk(tab)
      if (!opts.quiet) {
        const status = tab.dirty
          ? 'נשמרה גרסה של ' + target.name + '. יש שינויים חדשים שטרם נשמרו.'
          : (word ? 'נשמר כמסמך Word: ' : docx ? 'נשמר כקובץ Word ואומת: ' : 'נשמר ואומת: ') +
            target.name +
            payload.detail
        toast(status, [], 7000)
      }
      await saveDraft(tab)
      events.emit('tabs')
      events.emit('saved')
      return 'file'
    }
  } catch (e) {
    if (e.name === 'AbortError') return null
    return stop(e.status === 409 ? changedMessage : saveError(e))
  } finally {
    release?.()
  }
}

export { askChoice }
