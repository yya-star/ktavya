// @ts-check
// טיוטות ויומן עריכות (שחזור אחרי סגירה)
import { ls } from '../disk.js'
import { FORMAT_VERSION } from '../../doc/model.js'
import { userPrefs } from '../../ctx/prefs.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { events } from '../../ctx/events.js'
import { services } from '../../ctx/services.js'
import { parseFile, serializeTab, store } from '../storage.js'
import { textStamp } from '../../util.js'
import { rememberPlace } from '../../editor/place.js'
import { rememberTabs } from './session.js'
import { tabJSONLater } from './draftjson.js'

// ---------- טיוטות ----------
const stateOf = tab => (tab === docState.tab ? docState.view.state : tab.state)
/** @param {any} tab @param {string} [json] @returns {import('./restore.js').DraftRecord} */
function draftRecord(tab, json = JSON.stringify(serializeTab(tab, stateOf(tab)))) {
  return {
    docId: tab.docId,
    title: tab.meta.title,
    json,
    modified: new Date().toISOString(),
    fileName: tab.fileName,
    dirtyFile: tab.dirty,
    ...(tab.handle?.disk ? { filePath: tab.handle.path } : {}),
    ...(tab.lastWritten != null ? { textSig: writtenSig(tab) } : tab.textSig ? { textSig: tab.textSig } : {}),
    ...(tab.locked ? { locked: true } : {}),
    ...(tab.wordHash ? { wordHash: tab.wordHash } : {}),
    ...(tab.away ? { away: tab.away } : {}),
    ...(tab.fileStamp ? { fileStamp: tab.fileStamp } : {})
  }
}
// החתימה של הטקסט שנשמר לקובץ – פעם אחת לכל שמירה, ולא בכל טיוטה (בחיבור גדול – מאות אלפי תווים)
const sigs = new WeakMap()
/** @param {any} tab @param {string} text @param {string} sig */
export const knowStamp = (tab, text, sig) => sigs.set(tab, { text, sig })
function writtenSig(tab) {
  const was = sigs.get(tab)
  if (was && was.text === tab.lastWritten) return was.sig
  const sig = textStamp(tab.lastWritten)
  knowStamp(tab, tab.lastWritten, sig)
  return sig
}
const journalKey = id => 'ktav-studio-last-edit-' + id
export function readJournal(id) {
  try {
    const record = JSON.parse(ls.getItem(journalKey(id)))
    return record && (!record.docId || record.docId === id) ? record : null
  } catch {
    return null
  }
}

function journalCurrent(tab) {
  try {
    ls.setItem(journalKey(tab.docId), JSON.stringify(draftRecord(tab)))
  } catch {
    // A journal is best effort. Only a confirmed draft can clear the error.
  }
}

export function preservePendingEdits() {
  editorHooks.openBox?.write()
  rememberPlace()
  for (const tab of docState.tabs) {
    if (!tab.draftDirty) continue
    journalCurrent(tab)
    saveDraft(tab)
  }
}

function validOrNewer(record) {
  try {
    parseFile(record.json)
    return true
  } catch {
    // Do not replace a document from a newer version with an older copy.
    try {
      return JSON.parse(record.json)?.version > FORMAT_VERSION
    } catch {
      return false
    }
  }
}

export async function latestDraft(id, requirePrimary = false) {
  let draft
  try {
    draft = await store.getDraft(id)
  } catch (err) {
    const journal = readJournal(id)
    if (requirePrimary || !journal) throw err
    return journal
  }
  const journal = readJournal(id)
  if (!journal || !draft) return journal || draft
  const [first, second] = journal.modified >= draft.modified ? [journal, draft] : [draft, journal]
  // Avoid an extra parse for the normal single-copy recovery path.
  if (first.json === second.json || validOrNewer(first) || !validOrNewer(second)) return first
  services.alert?.(
    'recovered:' + id,
    'העותק האחרון של ״' + second.title + '״ פגום. נבחר עותק קודם. בדקו את השינויים האחרונים לפני שמירה לקובץ.',
    [],
    { tab: null }
  )
  return second
}

function reportFailure(tab, kind, error) {
  const draft = kind === 'draft'
  if (draft) {
    tab.draftError = true
    tab.draftDirty = true
    if (docState.tabs.includes(tab)) journalCurrent(tab)
  } else tab.backupError = true
  console.warn(kind + ' save failed', error)
  if (docState.tabs.includes(tab))
    services.alert?.(
      kind + ':' + tab.docId,
      draft
        ? 'שמירת הטיוטה נכשלה. שמרו לקובץ או נסו שוב לפני הסגירה.'
        : 'הטיוטה נשמרה, אך יצירת הגיבוי בהיסטוריה נכשלה.',
      [{ label: 'ניסיון חוזר', close: false, run: () => saveDraft(tab) }],
      { tab }
    )
}

// שמירות טיוטה של אותו חיבור בתור – כתיבה מאוחרת לא נדרסת על ידי כתיבה קודמת שהסתיימה אחריה.
// התוכן נלקח ברגע הבקשה; חיבורים שונים נשמרים במקביל.
// gentle – הטקסט נכתב בחלקים, בלי לעצור את ההקלדה. רק לשמירה שאף אחד לא ממתין לה.
const pendingDrafts = new Map()
export async function saveDraft(tab = docState.tab, gentle = false) {
  if (!tab) return false
  if (tab === docState.tab) editorHooks.openBox?.write()
  if (tab.placeholder) return true
  cancelDraftTimer(tab)
  if (tab === docState.tab) tab.state = docState.view.state
  const revision = tab.revision || 0
  let record, ready
  try {
    ready = gentle ? tabJSONLater(tab, stateOf(tab)) : null
    ready?.catch(() => {}) // הכישלון מטופל בתור, למטה
    record = draftRecord(tab, ready ? '' : undefined)
  } catch (error) {
    reportFailure(tab, 'draft', error)
    events.emit('saved')
    return false
  }
  const prev = pendingDrafts.get(record.docId)?.catch(() => false) || Promise.resolve()
  const job = prev.then(async () => {
    try {
      if (ready) record.json = await ready
    } catch (error) {
      reportFailure(tab, 'draft', error)
      return false
    }
    return writeDraft(tab, record, revision, !!ready)
  })
  pendingDrafts.set(record.docId, job)
  try {
    return await job
  } finally {
    if (pendingDrafts.get(record.docId) === job) pendingDrafts.delete(record.docId)
    events.emit('saved')
  }
}

function clearJournal(record) {
  const journal = readJournal(record.docId)
  if (!journal) return
  if (journal.modified < record.modified || (journal.modified === record.modified && journal.json === record.json)) {
    try {
      ls.removeItem(journalKey(record.docId))
    } catch {
      // A stale journal is superseded by the confirmed draft on restore.
    }
  }
}

async function writeDraft(tab, record, revision, gentle) {
  try {
    await store.putDraft(record, gentle)
  } catch (error) {
    reportFailure(tab, 'draft', error)
    return false
  }
  store.available = true
  if ((tab.revision || 0) === revision) {
    clearJournal(record)
    tab.draftDirty = false
    tab.draftError = false
    services.clearAlert?.('draft:' + tab.docId)
  }
  tab.lastDraftSave = new Date()
  if (Date.now() - tab.lastAutoVersion > 10 * 60 * 1000) {
    try {
      await store.addVersion(tab.docId, 'גיבוי אוטומטי', record.json, 'auto')
      tab.lastAutoVersion = Date.now()
      tab.backupError = false
      services.clearAlert?.('backup:' + tab.docId)
      events.emit('auto-version', tab)
    } catch (error) {
      reportFailure(tab, 'backup', error)
    }
  }
  return true
}
// מתי נשמרת טיוטה מעצמה: בהפסקה בכתיבה, במעבר לחלון אחר, ובהקלדה רצופה – לפי ההגדרה (prefs.draftMin)
// הטיוטה הראשונה מאז שהחיבור נפתח לא מחכה: בלעדיה חיבור חדש לא נמצא עדיין במחשב
export const draftTiming = { first: 1200, firstTyping: 3500, pause: 30000, minute: 60000 }
// Each tab has its own idle timer and a fixed deadline during continuous typing.
// Wait for the previous write before serializing another automatic snapshot.
const draftTimers = new WeakMap()
function cancelDraftTimer(tab) {
  const timers = draftTimers.get(tab)
  if (!timers) return
  clearTimeout(timers.idle)
  clearTimeout(timers.deadline)
  draftTimers.delete(tab)
}
export function scheduleDraft(tab = docState.tab) {
  if (!tab) return
  const timers = draftTimers.get(tab) || {}
  draftTimers.set(tab, timers)
  const flush = async () => {
    if (draftTimers.get(tab) !== timers) return
    clearTimeout(timers.idle)
    clearTimeout(timers.deadline)
    timers.waiting = true
    const pending = pendingDrafts.get(tab.docId)
    if (pending) await pending.catch(() => false)
    if (draftTimers.get(tab) !== timers) return
    cancelDraftTimer(tab)
    if (tab.draftDirty && docState.tabs.includes(tab)) await saveDraft(tab, true)
  }
  if (timers.waiting) return
  clearTimeout(timers.idle)
  const first = !tab.lastDraftSave && !pendingDrafts.has(tab.docId)
  timers.idle = setTimeout(flush, first ? draftTiming.first : draftTiming.pause)
  if (userPrefs.prefs?.boundedDrafts !== false && !timers.deadline)
    timers.deadline = setTimeout(
      flush,
      first ? draftTiming.firstTyping : (userPrefs.prefs?.draftMin || 10) * draftTiming.minute
    )
}

/** ההגדרה השתנתה: הזמן נספר מחדש לפיה */
export function restartDraftTimers() {
  for (const tab of docState.tabs) {
    cancelDraftTimer(tab)
    if (tab.draftDirty) scheduleDraft(tab)
  }
}
/** מעבר לחלון אחר */
export function saveDraftsAway() {
  for (const tab of docState.tabs) if (tab.draftDirty && !pendingDrafts.has(tab.docId)) saveDraft(tab, true)
}

export function markChanged(tab = docState.tab) {
  const was = tab.dirty && tab.draftDirty
  if (tab.placeholder) {
    tab.placeholder = false
    rememberTabs()
  }
  tab.revision = (tab.revision || 0) + 1
  tab.dirty = true
  tab.restoredDirty = false
  tab.draftDirty = true
  scheduleDraft(tab)
  if (!was) events.emit('saved')
}
