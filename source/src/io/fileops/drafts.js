// @ts-check
// טיוטות ויומן עריכות (שחזור אחרי סגירה)
import { ls } from '../disk.js'
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { serializeTab, store } from '../storage.js'
import { debounce, textStamp } from '../../util.js'
import { rememberPlace } from '../../editor/place.js'

// ---------- טיוטות ----------
/** @returns {import('./restore.js').DraftRecord} */
function draftRecord(tab) {
  const state = tab === docState.tab ? docState.view.state : tab.state
  return {
    docId: tab.docId,
    title: tab.meta.title,
    json: JSON.stringify(serializeTab(tab, state)),
    modified: new Date().toISOString(),
    fileName: tab.fileName,
    dirtyFile: tab.dirty,
    ...(tab.handle?.disk ? { filePath: tab.handle.path } : {}),
    ...(tab.lastWritten != null
      ? { textSig: textStamp(tab.lastWritten) }
      : tab.textSig
        ? { textSig: tab.textSig }
        : {}),
    ...(tab.wordHash ? { wordHash: tab.wordHash } : {}),
    ...(tab.fileStamp ? { fileStamp: tab.fileStamp } : {})
  }
}
const journalKey = id => 'ktav-studio-last-edit-' + id
export function readJournal(id) {
  try {
    return JSON.parse(ls.getItem(journalKey(id)))
  } catch {
    return null
  }
}
export function preservePendingEdits() {
  rememberPlace()
  for (const tab of docState.tabs) {
    if (!tab.draftDirty) continue
    try {
      ls.setItem(journalKey(tab.docId), JSON.stringify(draftRecord(tab)))
    } catch {
      /* The ordinary draft still runs if synchronous storage is full. */
    }
    saveDraft(tab)
  }
}
export async function latestDraft(id) {
  const journal = readJournal(id)
  let draft
  try {
    draft = await store.getDraft(id)
  } catch (err) {
    if (!journal) throw err
  }
  return journal && (!draft || journal.modified >= draft.modified) ? journal : draft
}
// שמירות טיוטה של אותו חיבור בתור – כתיבה מאוחרת לא נדרסת על ידי כתיבה קודמת שהסתיימה אחריה.
// התוכן נלקח ברגע הבקשה; חיבורים שונים נשמרים במקביל.
const pendingDrafts = new Map()
export async function saveDraft(tab = docState.tab) {
  if (!tab) return
  if (tab === docState.tab) tab.state = docState.view.state
  const revision = tab.revision || 0
  const record = draftRecord(tab),
    prev = pendingDrafts.get(record.docId)
  const job = (prev ? prev.catch(() => {}) : Promise.resolve()).then(() => writeDraft(tab, record, revision))
  pendingDrafts.set(record.docId, job)
  try {
    await job
  } finally {
    if (pendingDrafts.get(record.docId) === job) pendingDrafts.delete(record.docId)
  }
}
async function writeDraft(tab, record, revision) {
  const json = record.json
  try {
    await store.putDraft(record)
    const journal = readJournal(tab.docId)
    // באותה חותמת זמן מוחקים את יומן העריכות רק אם התוכן זהה
    if (
      journal &&
      (journal.modified < record.modified || (journal.modified === record.modified && journal.json === json))
    ) {
      try {
        ls.removeItem(journalKey(tab.docId))
      } catch {}
    }
    if ((tab.revision || 0) === revision) tab.draftDirty = false
    tab.lastDraftSave = new Date()
    store.available = true
    // גיבוי אוטומטי כל 10 דקות עבודה
    if (Date.now() - tab.lastAutoVersion > 10 * 60 * 1000) {
      tab.lastAutoVersion = Date.now()
      await store.addVersion(tab.docId, 'גיבוי אוטומטי', json, 'auto')
    }
  } catch (e) {
    store.available = false
    console.warn('draft save failed', e)
  }
  events.emit('saved')
}
export const scheduleDraft = debounce(() => saveDraft(), 1200)

export function markChanged() {
  const tab = docState.tab
  const was = tab.dirty && tab.draftDirty
  tab.revision = (tab.revision || 0) + 1
  tab.dirty = true
  tab.restoredDirty = false
  tab.draftDirty = true
  scheduleDraft()
  if (!was) events.emit('saved')
}
