// @ts-check
// הפס שמעל חיבור שנפתח כשהקובץ שלו היה בשימוש במקום אחר, והמעקב עד שהקובץ מתפנה (io/fileops/inuse.js)
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { services } from '../../ctx/services.js'
import { disk, DiskHandle } from '../../io/disk.js'
import { sha256 } from '../../io/fileops/content.js'
import { saveDraft, markChanged } from '../../io/fileops/drafts.js'
import { holderText, useOf } from '../../io/fileops/inuse.js'
import { openText, openWord } from '../../io/fileops/open.js'
import { saveCurrent } from '../../io/fileops/save.js'
import { closeTab, switchTab } from '../../io/fileops/tabs.js'
import { sameTarget } from '../../io/fileops/target.js'
import { textStamp } from '../../util.js'
import { toast } from '../dom.js'

const EVERY = 5000
/** הלשוניות שהפס שלהן מוצג, ומה כתוב בו @type {Map<any, string>} */
const shown = new Map()
/** קבצים שכבר התפנו @type {WeakSet<object>} */
const free = new WeakSet()
const working = new WeakSet()

const key = tab => 'away:' + tab.docId
const waiting = tab => tab.away && tab.away.mode !== 'read' && !free.has(tab.away)

function leave(tab) {
  tab.away = null
  saveDraft(tab)
  events.emit('tabs')
}

/** הקריאה בלבד נגמרת, והחיבור נשאר עותק שעוד לא נשמר לקובץ */
export function editCopy(tab = docState.tab) {
  if (!tab?.away || tab.away.mode === 'merge') return
  leave(tab)
  markChanged(tab)
}

/** פעולה אחת בכל פעם, ורק כשהקובץ עדיין פנוי
 * @param {any} tab @param {(handle: DiskHandle, file: File) => Promise<unknown>} action */
async function withFile(tab, action) {
  const { away } = tab
  if (!away || working.has(tab)) return
  working.add(tab)
  try {
    const handle = new DiskHandle(away.path, away.name),
      use = await useOf(handle)
    if (use?.busy) {
      away.use = use
      free.delete(away)
      sync()
      toast(`הקובץ ״${away.name}״ שוב ${holderText(use)}. תופיע הודעה כשיתפנה.`, [], 7000)
      return
    }
    await action(handle, await handle.getFile())
  } catch (e) {
    services.logError?.(e, 'inuse')
    toast(`הפעולה לא הושלמה, והחיבור נשאר כמו שהיה: ${e.status === 404 ? 'הקובץ המקורי לא נמצא' : e.message}`, [], 9000)
  } finally {
    working.delete(tab)
  }
}

/** הקובץ כמו שהוא עכשיו, לעריכה, במקום העותק לקריאה */
const toEditing = tab =>
  withFile(tab, async (handle, file) => {
    if (tab.meta.word) await openWord(file, handle)
    else await openText(await file.text(), file.name, handle)
    for (const other of docState.tabs)
      if (other.handle && (await sameTarget(other.handle, handle))) {
        await closeTab(tab, { force: true })
        switchTab(other)
        return
      }
  })

/** השינויים של העותק נכנסים לקובץ. אם הקובץ לא השתנה – שמירה רגילה אליו; אחרת – מסמך חדש שבו כל השינויים מסומנים */
const toFile = tab =>
  withFile(tab, async (handle, file) => {
    const word = !!tab.meta.word,
      bytes = new Uint8Array(await file.arrayBuffer()),
      text = word ? '' : await file.text(),
      stamp = word ? await sha256(bytes) : textStamp(text)
    let open = false
    for (const other of docState.tabs) open ||= !!other.handle && (await sameTarget(other.handle, handle)) === true
    if (!open && stamp && stamp === tab.away.stamp) {
      tab.handle = handle
      tab.fileName = handle.name
      if (word) {
        tab.wordFile = handle.name
        tab.wordHash = stamp
        tab.fileStamp = { lastModified: file.lastModified, size: file.size }
      } else tab.lastWritten = text
      leave(tab)
      await saveCurrent(tab)
      return
    }
    const { mergeAway } = await import('../dialogs/mergeaway.js')
    if (await mergeAway(tab, file, text, open ? null : handle)) leave(tab)
  })

/** @param {any} tab @returns {[string, { label: string, close?: boolean, run: () => unknown }[], boolean]} הנוסח, הכפתורים, והאם להציג מעל כל חיבור */
function look(tab) {
  const { mode, name, use } = tab.away,
    copy = { label: 'עריכה בעותק', close: false, run: () => editCopy(tab) },
    was = `״${name}״ ${holderText(use)}.`
  if (free.has(tab.away))
    return mode === 'merge'
      ? [
          `הקובץ ״${name}״ פנוי עכשיו. אפשר לשלב בו את השינויים מהעותק.`,
          [{ label: 'שילוב השינויים', close: false, run: () => toFile(tab) }],
          true
        ]
      : [
          `הקובץ ״${name}״ פנוי עכשיו לעריכה.`,
          [{ label: 'מעבר לעריכה', close: false, run: () => toEditing(tab) }, copy],
          true
        ]
  if (mode === 'merge') return [`זה עותק לעריכה. ${was} כשהקובץ יתפנה תופיע כאן הודעה, ואפשר יהיה לשלב.`, [], false]
  if (mode === 'wait') return [`לקריאה בלבד. ${was} תופיע הודעה כשיתפנה.`, [copy], false]
  return [`לקריאה בלבד. ${was}`, [copy], false]
}

/** @type {ReturnType<typeof setInterval> | null} */
let timer = null
function sync() {
  for (const tab of [...shown.keys()])
    if (!tab.away || !docState.tabs.includes(tab)) {
      shown.delete(tab)
      services.clearAlert?.(key(tab))
      // העורכים בודקים מחדש אם מותר לכתוב
      if (tab === docState.tab)
        docState.view.dispatch(docState.view.state.tr.setMeta('metaChanged', true).setMeta('addToHistory', false))
    }
  for (const tab of docState.tabs) {
    if (!tab.away) continue
    const [message, actions, everywhere] = look(tab)
    if (shown.get(tab) === message) continue
    shown.set(tab, message)
    services.alert?.(key(tab), message, actions, { tab: everywhere ? null : tab, kind: 'info' })
  }
  const need = disk.on && docState.tabs.some(waiting)
  if (need) timer ??= setInterval(check, EVERY)
  else if (timer) {
    clearInterval(timer)
    timer = null
  }
}

let checking = false
async function check() {
  if (checking) return
  checking = true
  try {
    for (const tab of docState.tabs.filter(waiting)) {
      const { away } = tab,
        use = await useOf(new DiskHandle(away.path, away.name))
      if (!use || use.missing) continue
      if (use.busy) away.use = use
      else free.add(away)
    }
  } finally {
    checking = false
  }
  sync()
}

export function installInUseBar() {
  events.on('tabs', sync)
  events.on('tab', sync)
  window.addEventListener('focus', () => timer && check())
}
