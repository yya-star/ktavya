// שמירה: פורמט קובץ, IndexedDB (טיוטות, גרסאות), העדפות אישיות
import { Node as PMNode } from 'prosemirror-model'
import { schema } from '../doc/schema.js'
import { FORMAT_VERSION, defaultSystems, defaultStyles, defaultSettings, templateLayout } from '../doc/model.js'
import { clone, hashString } from '../util.js'

export const GENERATOR = 'כתביא 3.3'

// ---------- סידור לקובץ ----------
export function serializeTab(tab, state) {
  const { orphanKey } = tab._keys
  const st = state || tab.state
  const meta = { ...tab.meta }
  return {
    format: 'ktav-yad',
    version: FORMAT_VERSION,
    generator: GENERATOR,
    docId: tab.docId,
    saved: new Date().toISOString(),
    meta,
    doc: st.doc.toJSON(),
    orphans: (orphanKey.getState(st) || { bin: [] }).bin,
    // 2.10: מסמך Word – החבילה המקורית (לשמירה נאמנה חזרה ל־‎.docx)
    ...(tab.wordPkg && tab.meta.word ? { wordPkg: tab.wordPkg, wordFile: tab.wordFile || null } : {}),
  }
}

export class FileError extends Error { constructor(msg, detail) { super(msg); this.detail = detail } }

// קריאה ובדיקה של קובץ חיבור
export function parseFile(text) {
  let data
  try { data = JSON.parse(text) } catch (e) { throw new FileError('הקובץ אינו בפורמט JSON תקין – ייתכן שהוא פגום או קטוע.', e.message) }
  if (!data || typeof data !== 'object') throw new FileError('תוכן הקובץ אינו מוכר.')
  if (data.format !== 'ktav-yad') {
    // ניסיון ייבוא מפורמטים אחרים
    if (data.type === 'doc' && data.content) data = { format: 'ktav-yad', version: 1, doc: data, meta: {} }
    else throw new FileError('זה אינו קובץ ״כתביא״ (חסר השדה format).')
  }
  const warnings = []
  if (data.version > FORMAT_VERSION) throw new FileError('הקובץ נוצר בגרסה חדשה יותר של התוכנה (' + data.version + '). ייתכן שחלק מהמידע לא יוצג.')
  data = migrate(data, warnings)
  let doc
  try {
    doc = PMNode.fromJSON(schema, data.doc)
    doc.check()
  } catch (e) {
    throw new FileError('מבנה המסמך בקובץ פגום: ' + e.message, e.message)
  }
  const meta = normalizeMeta(data.meta || {})
  const word = meta.word && data.wordPkg && typeof data.wordPkg.b64 === 'string' ? { wordPkg: data.wordPkg, wordFile: data.wordFile || null } : {}
  if (meta.word && !word.wordPkg) delete meta.word
  return { doc, meta, orphans: Array.isArray(data.orphans) ? data.orphans : [], docId: data.docId || null, warnings, ...word }
}

function migrate(data, warnings) {
  // גרסה 1 היא הראשונה – כאן יתווספו המרות בעתיד
  return data
}

// השלמת שדות חסרים מתוך ברירות המחדל (תאימות קדימה ואחורה)
export function normalizeMeta(m) {
  const systems = Array.isArray(m.systems) && m.systems.length ? m.systems : defaultSystems()
  const ds = defaultSystems()[0]
  for (const s of systems) for (const [k, v] of Object.entries(ds)) if (!(k in s)) s[k] = k === 'id' ? s.id : v
  const styles = deepFill(m.styles || {}, defaultStyles())
  const layout = m.layout && m.layout.sections ? m.layout : templateLayout((m.layout && m.layout.template) || 'mb', systems)
  layout.page = { ...templateLayout(layout.template || 'mb', systems).page, ...(layout.page || {}) }
  layout.body = { columns: 1, sideWidth: 0.26, sideGap: 5, ...(layout.body || {}) }
  return {
    title: m.title || 'חיבור',
    created: m.created || new Date().toISOString(),
    systems,
    styles,
    layout,
    layouts: m.layouts || {},
    settings: { ...defaultSettings(), ...(m.settings || {}) },
    profiles: m.profiles && m.profiles.length ? m.profiles : [{ id: 'full', name: 'ספר מלא', hide: [] }],
    profile: m.profile || 'full',
    ...(m.word ? { word: m.word } : {}),
    ...(m.wnum ? { wnum: m.wnum } : {}),
    ...(m.leaflet ? { leaflet: m.leaflet } : {}),
  }
}
function deepFill(obj, def) {
  const out = Array.isArray(def) ? [...(obj || [])] : { ...obj }
  for (const [k, v] of Object.entries(def)) {
    if (!(k in out)) out[k] = clone(v)
    else if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object') out[k] = deepFill(out[k], v)
  }
  return out
}

// שחזור טקסט מקובץ פגום (מיטב היכולת)
export function salvageText(text) {
  const out = []
  const re = /"text"\s*:\s*"((?:[^"\\]|\\.)*)"/g
  let m
  while ((m = re.exec(text))) { try { out.push(JSON.parse('"' + m[1] + '"')) } catch (e) { } }
  return out.join(' ')
}

// ---------- IndexedDB ----------
let dbp = null
function db() {
  if (dbp) return dbp
  dbp = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('אין IndexedDB'))
    const r = indexedDB.open('ktav-studio', 2)
    r.onupgradeneeded = () => {
      const d = r.result
      if (!d.objectStoreNames.contains('docs')) d.createObjectStore('docs', { keyPath: 'docId' })
      if (!d.objectStoreNames.contains('versions')) { const v = d.createObjectStore('versions', { keyPath: 'vid', autoIncrement: true }); v.createIndex('docId', 'docId') }
    }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
  return dbp
}
function tx(store, mode, f) {
  return db().then(d => new Promise((resolve, reject) => {
    const t = d.transaction(store, mode)
    const s = t.objectStore(store)
    let result
    Promise.resolve(f(s)).then(r => { result = r }, err => {
      try { t.abort() } catch { }
      reject(err)
    })
    t.oncomplete = () => resolve(result)
    t.onerror = () => reject(t.error)
    t.onabort = () => reject(t.error || new Error('abort'))
  }))
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })

export const store = {
  available: true,
  async putDraft(rec) { return tx('docs', 'readwrite', s => req(s.put(rec))) },
  async getDraft(id) { return tx('docs', 'readonly', s => req(s.get(id))) },
  async allDrafts() { return tx('docs', 'readonly', s => req(s.getAll())) },
  async deleteDraft(id) { return tx('docs', 'readwrite', s => req(s.delete(id))) },
  async addVersion(docId, label, json, kind = 'manual') {
    const rec = { docId, label, kind, time: new Date().toISOString(), json, size: json.length, hash: hashString(json) }
    const r = await tx('versions', 'readwrite', s => req(s.add(rec)))
    // שמירה על מספר מוגבל של גרסאות אוטומטיות
    if (kind === 'auto') {
      const all = (await this.versions(docId)).filter(v => v.kind === 'auto')
      if (all.length > 15) for (const v of all.slice(0, all.length - 15)) await this.deleteVersion(v.vid)
    }
    return r
  },
  async versions(docId) {
    return tx('versions', 'readonly', s => req(s.index('docId').getAll(docId))).then(a => a.sort((x, y) => x.time < y.time ? -1 : 1))
  },
  async restoreBooks(entries) {
    const database = await db()
    await new Promise((resolve, reject) => {
      const tr = database.transaction(['docs','versions'],'readwrite')
      tr.oncomplete = resolve
      tr.onabort = tr.onerror = () => reject(tr.error || new Error('השחזור לא נכתב'))
      try {
        for (const {draft,versions} of entries) {
          tr.objectStore('docs').add(draft)
          for (const v of versions) tr.objectStore('versions').add({
            docId:draft.docId, label:v.label, time:v.time, json:v.json,
            kind:'restored', size:v.json.length, hash:hashString(v.json)
          })
        }
      } catch (err) { tr.abort(); reject(err) }
    })
  },
  async getVersion(vid) { return tx('versions', 'readonly', s => req(s.get(vid))) },
  async deleteVersion(vid) { return tx('versions', 'readwrite', s => req(s.delete(vid))) },
}

// ---------- העדפות אישיות ----------
const PREFS_KEY = 'ktav-studio-prefs'
export function loadPrefs() {
  let p = {}
  try { p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') } catch (e) { }
  return {
    view: 'write', writeLayout: 'pages', zoom: 1, pageZoom: 0.6, outline: true, rememberPlace: true, theme: 'light', ribbonTab: 'home', compactRibbon: true,
    ribbon: { hidden: [], order: [] }, keys: {}, openTabs: [], activeTab: null, startNew: false, autosaveMin: 5, spread: false, outlineTab: 'struct',
    ...p,
  }
}
export function savePrefs(p) { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)) } catch (e) { } }

// ---------- סימון ריצה (לזיהוי סגירה לא תקינה) ----------
export function markRunning() {
  let prev = null
  try { prev = localStorage.getItem('ktav-studio-running') } catch (e) { }
  try { localStorage.setItem('ktav-studio-running', new Date().toISOString()) } catch (e) { }
  window.addEventListener('pagehide', () => { try { localStorage.removeItem('ktav-studio-running') } catch (e) { } })
  return prev
}

// ---------- גישה לקבצים ----------
export function canFS() {
  try { return 'showSaveFilePicker' in window && window.self === window.top } catch (e) { return false }
}

export async function writeHandle(handle, text) {
  // createWritable כותב לקובץ זמני ומחליף רק בסגירה מוצלחת
  const w = await handle.createWritable()
  await w.write(new Blob([text], { type: 'application/json' }))
  await w.close()
  // אימות: קריאה חוזרת והשוואה
  const f = await handle.getFile()
  const back = await f.text()
  if (back !== text) throw new Error('האימות נכשל: התוכן שנקרא שונה מהתוכן שנכתב')
  return true
}

export function downloadText(name, text, mime = 'application/json') {
  const blob = new Blob([text], { type: mime + ';charset=utf-8' })
  downloadBlob(name, blob)
}
export function downloadBlob(name, blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.append(a)
  a.click()
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 2000)
}

export function pickFileInput(accept) {
  return new Promise(resolve => {
    const inp = document.createElement('input')
    inp.type = 'file'; inp.accept = accept
    inp.oncancel = () => resolve(null)
    inp.onchange = () => resolve(inp.files[0] || null)
    inp.click()
  })
}
