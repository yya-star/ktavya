// ניהול חיבורים פתוחים, שמירה, פתיחה, טיוטות וגרסאות
import { Node as PMNode, DOMParser as PMDOMParser, DOMSerializer } from 'prosemirror-model'
import { TextSelection } from 'prosemirror-state'
import { schema } from './schema.js'
import { app } from './ctx.js'
import { newDocMeta } from './model.js'
import { serializeTab, parseFile, FileError, salvageText, store, canFS, writeHandle, downloadText, downloadBlob, pickFileInput, normalizeMeta } from './storage.js'
import { orphanKey, fixIds } from './editor/plugins.js'
import { el, newId, debounce } from './util.js'
import { dialog, confirmDlg, promptDlg, toast } from './ui/dom.js'
import { exportHTML, exportText, exportDOCX } from './export.js'
import { closeNote } from './editor/notes.js'
import { readDocx } from './docx.js'
import { rememberPlace, restorePlace } from './editor/place.js'
import { sampleDoc } from './sample.js'

export function makeTab(doc, meta, opts = {}) {
  // מזהים חסרים/כפולים
  const st0 = app.makeState(doc, opts.orphans || [], meta)
  const tr = st0.tr
  let state = st0
  if (fixIds(st0.doc, tr)) state = st0.apply(tr)
  return {
    docId: opts.docId || newId('d'),
    meta,metaSnapshot:JSON.stringify(meta),
    state: app.makeState(state.doc, opts.orphans || [], meta),
    handle: opts.handle || null,
    fileName: opts.fileName || null,
    dirty: !!opts.dirty,
    draftDirty: false,
    lastFileSave: null,
    lastDraftSave: null,
    lastAutoVersion: Date.now(),
    _keys: { orphanKey },
  }
}

export function emptyDoc(title = 'חיבור חדש') {
  return schema.nodes.doc.create(null, [
    schema.nodes.heading.create({ level: 1, id: newId() }, schema.text(title)),
    schema.nodes.paragraph.create({ id: newId() }),
  ])
}

// ---------- לשוניות ----------
export function addTab(tab, activate = true, persist = true) {
  app.tabs.push(tab)
  if (activate) switchTab(tab)
  else app.emit('tabs')
  rememberTabs()
  if (persist) saveDraft(tab)
  return tab
}

export function switchTab(tab) {
  if (app.tab && app.tab !== tab) rememberPlace()
  if (app.activeInner) closeNote(app.activeInner)
  if (app.tab && app.tab !== tab){app.tab.state=app.view.state;if(app.tab.draftDirty)saveDraft(app.tab)}
  app.tab = tab
  app.applyDocCSS()
  // מצב חדש עם המטא של החיבור הזה
  app.view.updateState(tab.state)
  app.refreshNodeViews()
  app.view.dispatch(app.view.state.tr.setMeta('metaChanged', true).setMeta('addToHistory', false))
  app.prefs.activeTab = tab.docId
  app.savePrefs()
  app.emit('tabs'); app.emit('tab'); app.emit('meta'); app.emit('doc')
  document.title = tab.meta.title + ' – כתביא'
}

export async function closeTab(tab) {
  if (tab.dirty) {
    await saveDraft(tab)
    const status = store.available && !tab.draftDirty ? 'הטיוטה נשמרה בדפדפן.' : 'השמירה בדפדפן לא אושרה. אפשר לחזור ולשמור עותק לקובץ.'
    const ok = await confirmDlg('סגירת חיבור', `ב״${tab.meta.title}״ יש שינויים שלא נשמרו לקובץ. ${status} לסגור את הלשונית?`, 'סגירה')
    if (!ok) return
  }
  await saveDraft(tab)
  const i = app.tabs.indexOf(tab)
  if (i < 0) return
  app.tabs.splice(i, 1)
  if (!app.tabs.length) addTab(makeTab(emptyDoc(), newDocMeta()))
  else if (app.tab === tab) switchTab(app.tabs[Math.max(0, i - 1)])
  rememberTabs()
  app.emit('tabs')
}

function rememberTabs() {
  app.prefs.openTabs = app.tabs.map(t => t.docId)
  app.savePrefs()
}

// ---------- טיוטות ----------
function draftRecord(tab) {
  const state = tab === app.tab ? app.view.state : tab.state
  return {docId:tab.docId, title:tab.meta.title, json:JSON.stringify(serializeTab(tab,state)), modified:new Date().toISOString(), fileName:tab.fileName, dirtyFile:tab.dirty}
}
const journalKey = id => 'ktav-studio-last-edit-' + id
function readJournal(id) {
  try { return JSON.parse(localStorage.getItem(journalKey(id))) } catch { return null }
}
export function preservePendingEdits() {
  rememberPlace()
  for (const tab of app.tabs) {
    if (!tab.draftDirty) continue
    try { localStorage.setItem(journalKey(tab.docId), JSON.stringify(draftRecord(tab))) } catch { /* The ordinary draft still runs if synchronous storage is full. */ }
    saveDraft(tab)
  }
}
export async function latestDraft(id) {
  const journal = readJournal(id)
  let draft
  try { draft = await store.getDraft(id) } catch (err) { if (!journal) throw err }
  return journal && (!draft || journal.modified >= draft.modified) ? journal : draft
}
export async function saveDraft(tab = app.tab) {
  if (!tab) return
  if (tab === app.tab) tab.state = app.view.state
  const revision=tab.revision||0
  const record = draftRecord(tab), json = record.json
  try {
    await store.putDraft(record)
    const journal = readJournal(tab.docId)
    if (journal && journal.modified <= record.modified) {
      try { localStorage.removeItem(journalKey(tab.docId)) } catch { }
    }
    if((tab.revision||0)===revision)tab.draftDirty = false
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
  app.emit('saved')
}
export const scheduleDraft = debounce(() => saveDraft(), 1200)

export function markChanged() {
  const t = app.tab
  const was = t.dirty && t.draftDirty
  t.revision=(t.revision||0)+1
  t.dirty = true
  t.draftDirty = true
  scheduleDraft()
  if (!was) app.emit('saved')
}

// ---------- קבצים ----------
const saving = new WeakSet()
async function withFileSave(action) {
  const tab = app.tab
  if (saving.has(tab)) { toast('שמירה כבר מתבצעת בחיבור הזה'); return }
  saving.add(tab)
  try { return await action(tab) } finally { saving.delete(tab) }
}
export function save() { return withFileSave(saveCurrent) }
export function saveAs() { return withFileSave(saveCopy) }
// שמירה אוטומטית לקובץ: רק לחיבור שכבר נשמר לקובץ (יש לו handle) ויש בו שינויים. בלי חלונות ובלי גרסת "לפני שמירה".
export async function autoSaveAll() {
  for (const tab of app.tabs) {
    if (!tab.handle || !tab.dirty || saving.has(tab)) continue
    saving.add(tab)
    try { await saveCurrent(tab, { quiet: true }) } catch (e) { console.warn('autosave', e) } finally { saving.delete(tab) }
  }
}
async function saveCurrent(tab, opts = {}) {
  if (!tab.handle) return opts.quiet ? undefined : saveCopy(tab)
  const revision=tab.revision||0
  if (tab === app.tab) tab.state = app.view.state
  const text = JSON.stringify(serializeTab(tab), null, 1)
  try {
    const prior = await (await tab.handle.getFile()).text()
    if (tab.lastWritten != null && prior !== tab.lastWritten) {
      toast('הקובץ השתנה מחוץ לעורך. אפשר להוריד את העריכה כעותק נפרד.', [
        { label: 'הורדת עותק', run: () => downloadText(safeName(tab.meta.title) + '.ktav', text) }
      ], 9000)
      return
    }
    if (prior && !opts.quiet) await store.addVersion(tab.docId, 'תוכן הקובץ לפני שמירה', prior, 'beforeSave')
    await writeHandle(tab.handle, text)
    tab.lastWritten = text
    tab.dirty = (tab.revision||0)!==revision
    tab.lastFileSave = new Date()
    tab.lastAutoSave = opts.quiet ? tab.lastFileSave : tab.lastAutoSave
    if (!opts.quiet) toast('נשמר ואומת: ' + tab.fileName)
  } catch (e) {
    console.error(e)
    if (opts.quiet) { toast('השמירה האוטומטית לקובץ נכשלה: ' + e.message + '. אפשר לבדוק את מצב הטיוטה בשורת הכותרת.'); return }
    toast('השמירה לקובץ נכשלה: ' + e.message + '. מומלץ ״שמירה בשם״ או הורדת עותק.', [{ label: 'הורדת עותק', run: () => downloadText(safeName(tab.meta.title) + '.ktav', text) }], 9000)
  }
  await saveDraft(tab)
  app.emit('tabs'); app.emit('saved')
}

async function saveCopy(tab) {
  const revision = tab.revision || 0
  if (tab === app.tab) tab.state = app.view.state
  const text = JSON.stringify(serializeTab(tab), null, 1)
  const name = safeName(tab.meta.title) + '.ktav'
  if (canFS()) {
    try {
      const h = await window.showSaveFilePicker({ suggestedName: tab.fileName || name, types: [{ description: 'חיבור כתביא', accept: { 'application/json': ['.ktav'] } }] })
      const prior = await (await h.getFile()).text()
      if (prior) {
        parseFile(prior)
        await store.addVersion(tab.docId, 'לפני החלפה בשמירה בשם', prior, 'beforeSave')
      }
      await writeHandle(h, text)
      tab.handle = h; tab.fileName = h.name; tab.lastWritten = text
      tab.downloaded=false;tab.dirty = (tab.revision||0)!==revision; tab.lastFileSave = new Date()
      toast('נשמר ואומת: ' + h.name)
      await saveDraft(tab)
      app.emit('tabs'); app.emit('saved')
      return
    } catch (e) {
      if (e.name === 'AbortError') return
      toast('השמירה בשם נכשלה: ' + e.message, [
        { label: 'הורדת עותק', run: () => downloadText(name, text) }
      ], 9000)
      return
    }
  }
  // דפדפן ללא גישה ישירה לקבצים – הורדה
  downloadText(name, text)
  tab.fileName = name
  tab.dirty = (tab.revision||0)!==revision
  tab.lastFileSave = new Date()
  tab.downloaded = true
  toast('העותק נשלח להורדה. בדקו את הורדות הדפדפן: ' + name, [], 7000)
  await saveDraft(tab)
  app.emit('tabs'); app.emit('saved')
}

export function safeName(s) { return (s || 'חיבור').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) }

export async function open() {
  let file = null, handle = null
  if (canFS() && window.showOpenFilePicker) {
    try {
      [handle] = await window.showOpenFilePicker({ types: [{ description: 'חיבור כתביא, Word או טקסט', accept: { 'application/json': ['.ktav', '.json'], 'text/plain': ['.txt', '.md'], 'text/html': ['.html', '.htm'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'] } }] })
      file = await handle.getFile()
    } catch (e) { if (e.name === 'AbortError') return; handle = null }
  }
  if (!file) file = await pickFileInput('.ktav,.json,.txt,.md,.html,.htm,.docx')
  if (file) await openFile(file, handle)
}

export async function openFile(file, handle = null) {
  if (!/\.docx$/i.test(file.name)) return openText(await file.text(), file.name, handle)
  try {
    if (file.size > 32 * 1024 * 1024) throw new Error('גודל הקובץ עולה על 32 מגה־בייט.')
    const result = await readDocx(await file.arrayBuffer())
    previewDocx(file.name, result)
  } catch (error) {
    dialog({
      title: 'לא ניתן לפתוח את מסמך Word',
      body: el('p', {}, error instanceof RangeError ? 'מבנה קובץ Word אינו תקין.' : error.message),
      buttons: [{ label: 'סגירה', cls: 'pri' }],
    })
  }
}

function previewDocx(fileName, { doc, counts, warnings, title: docTitle, page }) {
  const pane = el('dialog', { class: 'docx-preview dlg', 'aria-labelledby': 'docx-preview-title', dir: 'rtl' })
  const finish = () => pane.close()
  pane.addEventListener('close', () => pane.remove(), { once: true })
  const title = el('h2', { id: 'docx-preview-title' }, fileName)
  const preview = el('div', { class: 'docx-preview-paper' })
  const serializer = DOMSerializer.fromSchema(schema)
  const fragment = serializer.serializeFragment(doc.content)
  const noteList = el('ol', { class: 'docx-note-list' })
  const noteElements = Array.from(fragment.querySelectorAll('.ky-note'))
  for (const [index, note] of noteElements.entries()) {
    const n = index + 1
    const label = note.dataset.sys === 's4' ? 'הערת שוליים' : 'הערת סיום'
    const entry = el('li', {}, el('strong', {}, label + ' · '), ...Array.from(note.childNodes))
    noteList.append(entry)
    note.replaceWith(el('sup', { title: label + ' ' + n }, n))
  }
  preview.append(fragment)
  if (noteElements.length) preview.append(el('details', { open: true }, el('summary', {}, 'הערות שוליים וסיום'), noteList))
  const summary = el('p', {}, 'תצוגה מקדימה לקריאה בלבד לפי מה שניתן לייבא. עריכה ועימוד זמינים אחרי המרה לעותק כתביא.')
  const stats = el('p', { class: 'hint' }, 'טבלאות שיובאו: ' + counts.tables + ' · הערות שוליים: ' + counts.footnotes + ' · הערות סיום: ' + counts.endnotes + (counts.lists ? ' · רשימות ממוספרות: ' + counts.lists : '') + (counts.images ? ' · תמונות: ' + counts.images : '') + (counts.pageBreaks ? ' · מעברי עמוד: ' + counts.pageBreaks : ''))
  const report = warnings.length ? el('details', {}, el('summary', {}, 'שינויים בייבוא'), el('ul', {}, warnings.map(item => el('li', {}, item)))) : null
  const keepPage = el('input', { type: 'checkbox', checked: null, 'data-word-page': true })
  const pageChoice = page ? el('label', { class: 'word-page-choice' }, keepPage,
    ' שימוש במידות המקור (' + page.w + '×' + page.h + ' מ״מ)' + (page.top != null ? ' ובשוליים שלו' : '')) : null
  const convert = el('button', { class: 'btn pri', onclick: () => {
    const name = docTitle || fileName.replace(/\.docx$/i, '')
    const meta = newDocMeta(name)
    if (page && keepPage.checked) Object.assign(meta.layout.page, page)
    addTab(makeTab(doc, meta, { dirty: true }))
    finish()
    toast('נוצר עותק לעריכה. אפשר לשמור אותו כקובץ כתביא באמצעות Ctrl+S.')
  } }, 'המרה לעותק כתביא')
  pane.append(
    el('div', { class: 'dlg-head' }, title),
    el('div', { class: 'dlg-body' }, summary, stats, pageChoice, report, preview),
    el('div', { class: 'dlg-foot' }, convert, el('button', { class: 'btn', autofocus: true, onclick: finish }, 'סגירה')),
  )
  document.body.append(pane)
  pane.showModal()
}

export async function openText(text, fileName, handle = null) {
  const ext = (fileName.split('.').pop() || '').toLowerCase()
  if (['txt', 'md', 'html', 'htm'].includes(ext)) return importPlain(text, fileName, ext)
  let parsed
  try { parsed = parseFile(text) } catch (e) {
    const msg = e instanceof FileError ? e.message : String(e)
    dialog({
      title: 'לא ניתן לפתוח את הקובץ', size: 'small',
      body: el('div', { style: { lineHeight: 1.6 } }, el('p', {}, msg), el('p', { class: 'hint' }, 'החיבורים הפתוחים לא שונו. אפשר לנסות לחלץ את הטקסט מהקובץ לחיבור חדש.')),
      buttons: [{ label: 'חילוץ טקסט לחיבור חדש', cls: 'pri', click: () => { const t = salvageText(text); importPlain(t || text, fileName.replace(/\.\w+$/, '') + ' (משוחזר).txt', 'txt') } }, { label: 'סגירה' }],
    })
    return
  }
  for (const w of parsed.warnings) toast(w, [], 8000)
  let docId = parsed.docId || newId('d')
  const existing = app.tabs.find(t => t.docId === docId)
  if (existing) {
    if (existing.dirty) {
      // לא דורסים: נפתח כעותק נפרד
      docId = newId('d');handle=null
      toast('החיבור כבר פתוח עם שינויים – הקובץ נפתח כעותק נפרד', [], 6000)
    } else {
      // מחליפים את תוכן הלשונית בתוכן הקובץ (התוכן הקודם נשמר כגרסה)
      try { await store.addVersion(existing.docId, 'לפני פתיחה מחדש מהקובץ', JSON.stringify(serializeTab(existing, existing === app.tab ? app.view.state : null)), 'beforeOpen') } catch (e) {
        addTab(makeTab(parsed.doc, parsed.meta, { orphans: parsed.orphans, dirty: true }))
        toast('הגיבוי נכשל. הקובץ נפתח בעותק חדש כדי לשמור על הלשונית הקודמת.')
        return
      }
      const i = app.tabs.indexOf(existing)
      const nt = makeTab(parsed.doc, parsed.meta, { docId, orphans: parsed.orphans, handle, fileName })
      nt.lastWritten=text
      app.tabs[i] = nt
      switchTab(nt)
      await saveDraft(nt)
      return
    }
  } else {
    // טיוטה קיימת באותו מזהה – נשמרת כגרסה לפני ההחלפה
    try {
      const d = await latestDraft(docId)
      if (d && d.json !== text) await store.addVersion(docId, 'טיוטה לפני פתיחת הקובץ', d.json, 'beforeOpen')
    } catch (e) {
      docId = newId('d')
      handle = null
      toast('לא ניתן היה לגבות את הטיוטה הקודמת. החיבור נפתח בעותק נפרד.')
    }
  }
  const tab = makeTab(parsed.doc, parsed.meta, { docId, orphans: parsed.orphans, handle, fileName })
  tab.lastWritten = text
  addTab(tab)
  await saveDraft(tab)
  toast('נפתח: ' + fileName)
}

function importPlain(text, fileName, ext) {
  let doc
  const title = fileName.replace(/\.\w+$/, '')
  if (ext === 'html' || ext === 'htm') {
    const d = new DOMParser().parseFromString(text, 'text/html')
    doc = PMDOMParser.fromSchema(schema).parse(d.body)
  } else {
    const blocks = []
    for (const para of text.replace(/\r/g, '').split(/\n{2,}|\n(?=#)/)) {
      const t = para.trim()
      if (!t) continue
      const m = ext === 'md' && t.match(/^(#{1,4})\s+(.*)$/)
      if (m) blocks.push(schema.nodes.heading.create({ level: m[1].length, id: newId() }, schema.text(m[2])))
      else blocks.push(schema.nodes.paragraph.create({ id: newId() }, schema.text(t.replace(/\n/g, ' '))))
    }
    if (!blocks.length) blocks.push(schema.nodes.paragraph.create({ id: newId() }))
    doc = schema.nodes.doc.create(null, blocks)
  }
  const meta = newDocMeta(title)
  addTab(makeTab(doc, meta, { dirty: true }))
  toast(`יובא כחיבור חדש: ${title}. שמור אותו כקובץ ״כתביא״ (Ctrl+S).`)
}

export async function newDoc() {
  const title=await promptDlg('חיבור חדש','שם החיבור','חיבור חדש')
  if(!title?.trim())return
  addTab(makeTab(emptyDoc(title.trim()),newDocMeta(title.trim())))
  const v=app.view;v.dispatch(v.state.tr.setSelection(TextSelection.atEnd(v.state.doc)));v.focus()
}

export function openSample() {
  const { doc, meta } = sampleDoc()
  addTab(makeTab(doc, meta))
}

export async function openDraft(docId) {
  const t = app.tabs.find(x => x.docId === docId)
  if (t) { switchTab(t); return }
  const d = await latestDraft(docId)
  if (!d) return
  try {
    const p = parseFile(d.json)
    const tab = makeTab(p.doc, p.meta, { docId, orphans: p.orphans, fileName: d.fileName, dirty: d.dirtyFile })
    addTab(restorePlace(tab))
    if (tab.hasPlace) app.view.dispatch(app.view.state.tr.scrollIntoView())
  } catch (e) { toast('הטיוטה פגומה: ' + e.message) }
}

export function downloadDraft(d) { downloadText(safeName(d.title) + '.ktav', d.json) }

export async function snapshot() {
  const label = await promptDlg('נקודת שחזור', 'תיאור קצר (לא חובה):', new Date().toLocaleString('he-IL'))
  if (label === null) return
  app.tab.state = app.view.state
  try {
    await store.addVersion(app.tab.docId, label, JSON.stringify(serializeTab(app.tab)), 'manual')
    toast('נשמרה נקודת שחזור')
  } catch (e) { toast('לא ניתן לשמור נקודת שחזור: ' + e.message) }
}

export async function openVersion(v, replace) {
  let p
  try { p = parseFile(v.json) } catch (e) { toast('הגרסה פגומה: ' + e.message); return }
  if (!replace) {
    const meta = p.meta
    meta.title = meta.title + ' (גרסה ' + new Date(v.time).toLocaleDateString('he-IL') + ')'
    addTab(makeTab(p.doc, meta, { orphans: p.orphans, dirty: true }))
    return
  }
  const tab = app.tab
  const revision = tab.revision
  await store.addVersion(tab.docId, 'לפני שחזור גרסה', JSON.stringify(serializeTab(tab, app.view.state)), 'beforeRestore')
  if (app.tab !== tab || tab.revision !== revision) { toast('החיבור השתנה. יש לבחור שוב את הגרסה לשחזור.'); return }
  if (app.activeInner) closeNote(app.activeInner)
  // שחזור כפעולה אחת שאפשר לבטל
  const view = app.view
  const {MetadataStep}=await import('./editor/metastep.js')
  const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, p.doc.content)
  tr.setMeta(orphanKey,{set:p.orphans}).step(new MetadataStep(JSON.stringify(tab.meta),JSON.stringify(p.meta)))
  view.dispatch(tr)

  toast('הגרסה שוחזרה (Ctrl+Z מבטל)')
}

// ---------- ייצוא ----------
export async function exportAs(fmt) {
  const tab = app.tab
  // Public exports follow the production profile. The working file always keeps all systems.
  const hiddenSections = new Set(tab.meta.profiles.find(p => p.id === tab.meta.profile)?.hide || [])
  const hidden = new Set(tab.meta.layout.sections.filter(s => s.position === 'hidden' || hiddenSections.has(s.id)).flatMap(s => s.systems))
  function visible(node) {
    if (node.type.name === 'note' && hidden.has(node.attrs.sys)) return null
    if (!node.childCount) return node
    const children = []
    node.forEach(child => { const c = visible(child); if (c) children.push(c) })
    return node.type.create(node.attrs, children, node.marks)
  }
  const doc = visible(app.view.state.doc)
  const name = safeName(tab.meta.title)
  if (fmt === 'html') downloadText(name + '.html', exportHTML(doc, tab.meta), 'text/html')
  else if (fmt === 'txt') downloadText(name + '.txt', exportText(doc, tab.meta, false), 'text/plain')
  else if (fmt === 'md') downloadText(name + '.md', exportText(doc, tab.meta, true), 'text/markdown')
  else if (fmt === 'docx') {
    const modes = {}
    let mapFonts = true
    const rows = tab.meta.systems.map(s => {
      const def = s.role === 'foot' ? 'footnote' : s.role === 'end' ? 'endnote' : s.role === 'side' ? 'inline' : 'end'
      modes[s.id] = def
      const sel = el('select', {})
      for (const [k, n] of [['end', 'סדרה בסוף החיבור (קישורים דו-כיווניים)'], ['footnote', 'הערות שוליים של Word'], ['endnote', 'הערות סיום של Word'], ['inline', 'בתוך הטקסט בסוגריים'], ['omit', 'השמטה']]) sel.append(el('option', { value: k }, n))
      sel.value = def
      sel.onchange = () => { modes[s.id] = sel.value }
      return [el('label', { class: 'l' }, s.name), sel]
    })
    dialog({
      title: 'ייצוא ל-Word', size: 'mid',
      body: el('div', {}, el('div', { class: 'hint' }, 'בחר לכל מערכת הערות כיצד תופיע בקובץ Word. התוכן בחיבור עצמו אינו משתנה. תמונות מקומיות מוטמעות בקובץ, טבלאות שומרות שורת כותרת חוזרת, ונוספים כותרת עליונה ומספרי עמודים לפי הגדרות העימוד.'), el('div', { class: 'frm' }, ...rows.flat(),
        el('label', { class: 'l' }, 'גופנים'), el('label', {}, el('input', { type: 'checkbox', checked: true, onchange: e => { mapFonts = e.target.checked } }), ' המרה לגופני Windows (FrankRuehl, David)'))),
      buttons: [{ label: 'ייצוא', cls: 'pri', click: () => {
        const { blob, report } = exportDOCX(doc, tab.meta, { modes, mapFonts })
        downloadBlob(name + '.docx', blob)
        toast('יוצא ל-Word. ' + report.join(' · '), [], 9000)
      } }, { label: 'ביטול' }],
    })
  }
}

// ---------- הערות יתומות ----------
export function restoreOrphan(b) {
  const view = app.view
  if (app.activeInner) closeNote(app.activeInner)
  let node
  try { node = PMNode.fromJSON(schema, b.json) } catch (e) { toast('לא ניתן לשחזר'); return }
  const pos = view.state.selection.from
  const tr = view.state.tr.insert(pos, node)
  view.dispatch(tr)
  toast('הביאור הוצמד במקום הסמן')
}
export async function dropOrphan(b) {
  const tab = app.tab
  if (!await confirmDlg('מחיקת ביאור מנותק', 'למחוק את הביאור מרשימת הביאורים המנותקים?', 'מחיקה') || tab !== app.tab) return
  const view = app.view
  const bin = (orphanKey.getState(view.state) || { bin: [] }).bin.filter(x => x.id !== b.id)
  view.dispatch(view.state.tr.setMeta(orphanKey, { set: bin }))
  app.emit('orphans')
}
