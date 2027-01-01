// @ts-check
// שמירה: פורמט קובץ, IndexedDB (טיוטות, גרסאות), העדפות אישיות
import { Node as PMNode } from 'prosemirror-model'
import { acceptPref, persistentPrefs } from '../ctx/prefs.js'
import { schema } from '../doc/schema.js'
import { slimJSON } from '../doc/lateattrs.js'
import { FORMAT_VERSION, defaultSystems, defaultStyles, defaultSettings, templateLayout } from '../doc/model.js'
import { ownIn, useAllOwn } from '../ornaments/own.js'
import { clone, hashString } from '../util.js'
import { LOCKED_FORMAT } from './filelock.js'
import { rescueNotes } from './lostsystems.js'
import { isTemplateRecord } from './templateRecord.js'
import { versionSummary } from './versionHistory.js'
import { surplusVersions } from './versionKeep.js'
import { disk, ls, driveStore } from './disk.js'

export const GENERATOR = 'רושם 0.4.0'

// ---------- סידור לקובץ ----------
// doc – מה שנכתב במקום הטקסט, כשהוא מוכן בנפרד (fileops/draftjson.js)
export function serializeTab(tab, state, doc = null) {
  const { orphanKey } = tab._keys
  const st = state || tab.state
  const meta = { ...tab.meta },
    ornaments = ownIn(st.doc)
  return {
    format: 'ktav-yad',
    version: FORMAT_VERSION,
    generator: GENERATOR,
    docId: tab.docId,
    saved: new Date().toISOString(),
    meta,
    doc: doc ?? slimJSON(st.doc.toJSON()),
    ...(ornaments ? { ornaments } : {}),
    orphans: (orphanKey.getState(st) || { bin: [] }).bin,
    // מסמך Word – החבילה המקורית (לשמירה נאמנה חזרה ל־‎.docx)
    ...(tab.wordPkg && tab.meta.word ? { wordPkg: tab.wordPkg, wordFile: tab.wordFile || null } : {})
  }
}

export class FileError extends Error {
  constructor(msg, detail) {
    super(msg)
    this.detail = detail
  }
}

// Check the serialized keys before a normalized document can replace the source.
const fileFields = new Set([
  'format',
  'version',
  'generator',
  'docId',
  'saved',
  'meta',
  'doc',
  'ornaments',
  'orphans',
  'wordPkg',
  'wordFile'
])
function unknownAttrs(node) {
  const extra = (raw, spec) => raw && Object.keys(raw).some(key => !Object.hasOwn(spec || {}, key))
  return (
    extra(node.attrs, schema.nodes[node.type]?.spec.attrs) ||
    node.marks?.some(mark => extra(mark.attrs, schema.marks[mark.type]?.spec.attrs)) ||
    node.content?.some(unknownAttrs)
  )
}

// קריאה ובדיקה של קובץ חיבור
export function parseFile(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch (e) {
    throw new FileError('הקובץ אינו בפורמט JSON תקין – ייתכן שהוא פגום או קטוע.', e.message)
  }
  if (!data || typeof data !== 'object') throw new FileError('תוכן הקובץ אינו מוכר.')
  if (data.format === LOCKED_FORMAT) throw new FileError('הקובץ מוגן בסיסמה. פתחו אותו קודם ברושם.')
  if (data.format !== 'ktav-yad') {
    // ניסיון ייבוא מפורמטים אחרים
    if (data.type === 'doc' && data.content) data = { format: 'ktav-yad', version: 1, doc: data, meta: {} }
    else throw new FileError('זה אינו קובץ ״רושם״ (חסר השדה format).')
  }
  const warnings = []
  if (data.version !== undefined && (!Number.isSafeInteger(data.version) || data.version < 1))
    throw new FileError('מספר הגרסה בקובץ אינו תקין.')
  if (data.version > FORMAT_VERSION)
    throw new FileError('הקובץ נוצר בגרסה חדשה יותר של התוכנה (' + data.version + '). ייתכן שחלק מהמידע לא יוצג.')
  data = migrate(data, warnings)
  const ownRead = useAllOwn(data.ornaments)
  let doc
  try {
    doc = PMNode.fromJSON(schema, data.doc)
    if (doc.type !== schema.topNodeType) throw new Error('נדרש מסמך שלם.')
    doc.check()
  } catch (e) {
    throw new FileError('מבנה המסמך בקובץ פגום: ' + e.message, e.message)
  }
  let meta
  try {
    meta = normalizeMeta(data.meta || {})
  } catch (e) {
    throw new FileError('הגדרות החיבור בקובץ פגומות.', e.message)
  }
  const word =
    meta.word && data.wordPkg && typeof data.wordPkg.b64 === 'string'
      ? { wordPkg: data.wordPkg, wordFile: data.wordFile || null }
      : {}
  const copyOnly =
    !ownRead ||
    Object.keys(data).some(k => !fileFields.has(k)) ||
    Object.keys(data.meta || {}).some(k => !Object.hasOwn(meta, k) && !['word', 'wnum', 'leaflet'].includes(k)) ||
    !!unknownAttrs(data.doc)
  if (copyOnly)
    warnings.push(
      'בקובץ יש שדות שרושם אינה מכירה. החיבור נפתח בעותק נפרד ללא השדות האלה. שמרו אותו בשם חדש כדי לשמור על המקור.'
    )
  if (meta.word && !word.wordPkg) delete meta.word
  return {
    doc,
    meta,
    orphans: Array.isArray(data.orphans) ? data.orphans : [],
    docId: data.docId || null,
    warnings,
    copyOnly,
    ...word
  }
}

function migrate(data, warnings) {
  rescueNotes(data)
  return data
}

// השלמת שדות חסרים מתוך ברירות המחדל (תאימות קדימה ואחורה)
export function normalizeMeta(m) {
  const systems = Array.isArray(m.systems) && m.systems.length ? m.systems : defaultSystems()
  const ds = defaultSystems()[0]
  for (const s of systems) for (const [k, v] of Object.entries(ds)) if (!(k in s)) s[k] = k === 'id' ? s.id : v
  const styles = deepFill(m.styles || {}, defaultStyles())
  const layout =
    m.layout && m.layout.sections ? m.layout : templateLayout((m.layout && m.layout.template) || 'mb', systems)
  layout.page = { ...templateLayout(layout.template || 'mb', systems).page, ...(layout.page || {}) }
  layout.body = { columns: 1, sideWidth: 0.26, sideGap: 5, ...(layout.body || {}) }
  // סטנדרט אחד לכל הביאורים – פעם אחת לכל חיבור: הערות שוליים וכותרות צד שנשמרו כ"חלון צף"
  // (ברירת המחדל הישנה) חוזרות לסטנדרט. editStd מסמן שזה נעשה, כדי שבחירה מכוונת אחר כך לא תימחק
  const settings0 = m.settings || {}
  if (!settings0.editStd) {
    for (const s of systems) if ((s.role === 'foot' || s.role === 'side') && s.edit === 'popup') s.edit = 'default'
  }
  return {
    title: m.title || 'חיבור',
    created: m.created || new Date().toISOString(),
    systems,
    styles,
    layout,
    layouts: m.layouts || {},
    settings: { ...defaultSettings(), printMode: 'book', showNestedOnWritingPages: false, ...settings0, editStd: 1 },
    profiles: m.profiles && m.profiles.length ? m.profiles : [{ id: 'full', name: 'ספר מלא', hide: [] }],
    profile: m.profile || 'full',
    ...(m.word ? { word: m.word } : {}),
    ...(m.wnum ? { wnum: m.wnum } : {}),
    ...(m.leaflet ? { leaflet: m.leaflet } : {})
  }
}
function deepFill(obj, def) {
  const out = Array.isArray(def) ? [...(obj || [])] : { ...obj }
  for (const [k, v] of Object.entries(def)) {
    if (!(k in out)) out[k] = clone(v)
    else if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object')
      out[k] = deepFill(out[k], v)
  }
  return out
}

// שחזור טקסט מקובץ פגום (מיטב היכולת)
export function salvageText(text) {
  const out = []
  const re = /"text"\s*:\s*"((?:[^"\\]|\\.)*)"/g
  let m
  while ((m = re.exec(text))) {
    try {
      out.push(JSON.parse('"' + m[1] + '"'))
    } catch (e) {}
  }
  return out.join(' ')
}

// ---------- IndexedDB ----------
// פתיחת המאגר מוגבלת בזמן. ב־Edge קרה שהפתיחה לא ענתה בכלל, והטעינה כולה נתקעה (חלון בלי לשוניות).
// עכשיו כל פעולה מחכה לכל היותר DB_WAIT_MS; אם המאגר נפתח מאוחר יותר – הפעולות הבאות משתמשות בו כרגיל.
const DB_WAIT_MS = 6000
let dbOpen = null
export const dbState = { ok: null, slow: false }
function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('אין IndexedDB'))
    const r = indexedDB.open('ktav-studio', 2)
    r.onupgradeneeded = () => {
      const d = r.result
      if (!d.objectStoreNames.contains('docs')) d.createObjectStore('docs', { keyPath: 'docId' })
      if (!d.objectStoreNames.contains('versions')) {
        const v = d.createObjectStore('versions', { keyPath: 'vid', autoIncrement: true })
        v.createIndex('docId', 'docId')
      }
    }
    r.onsuccess = () => {
      const d = r.result
      d.onversionchange = () => {
        try {
          d.close()
        } catch {}
        dbOpen = null
      }
      dbState.ok = true
      resolve(d)
    }
    r.onerror = () => {
      dbState.ok = false
      dbOpen = null
      reject(r.error)
    }
    r.onblocked = () => {
      dbState.slow = true
    }
  })
}
export function dbReady() {
  if (disk.on) return Promise.resolve(null)
  return dbOpen || (dbOpen = openDb())
}
function db() {
  const p = dbReady()
  if (dbState.ok) return p
  let t
  return Promise.race([
    p,
    new Promise((_, rej) => {
      t = setTimeout(() => {
        dbState.slow = true
        const e = new Error('מאגר הטיוטות של הדפדפן לא מגיב')
        e.name = 'DbTimeout'
        rej(e)
      }, DB_WAIT_MS)
    })
  ]).finally(() => clearTimeout(t))
}
function tx(store, mode, f) {
  return db().then(
    d =>
      new Promise((resolve, reject) => {
        const t = d.transaction(store, mode)
        const s = t.objectStore(store)
        let result
        Promise.resolve(f(s)).then(
          r => {
            result = r
          },
          err => {
            try {
              t.abort()
            } catch {}
            reject(err)
          }
        )
        t.oncomplete = () => resolve(result)
        t.onerror = () => reject(t.error)
        t.onabort = () => reject(t.error || new Error('abort'))
      })
  )
}
const req = r =>
  new Promise((res, rej) => {
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })

export const store = {
  available: true,
  async putDraft(rec) {
    return tx('docs', 'readwrite', s => req(s.put(rec)))
  },
  async getDraft(id) {
    return tx('docs', 'readonly', s => req(s.get(id)))
  },
  /** @returns {Promise<string[]>} */
  async draftIds() {
    return tx('docs', 'readonly', s => req(s.getAllKeys()))
  },
  /** @param {{ summary?: boolean, progress?: (done: number, all: number) => void }} [options] summary – בלי התוכן, לרשימות @returns {Promise<any[]>} */
  async allDrafts({ summary, progress } = {}) {
    if (!summary) return tx('docs', 'readonly', s => req(s.getAll()))
    const drafts = [],
      ids = await this.draftIds()
    for (const [i, id] of ids.entries()) {
      progress?.(i, ids.length)
      const d = await this.getDraft(id)
      if (d) drafts.push({ ...d, json: undefined })
    }
    return drafts
  },
  async deleteDraft(id) {
    return tx('docs', 'readwrite', s => req(s.delete(id)))
  },
  async addVersion(docId, label, json, kind = 'manual') {
    const rec = { docId, label, kind, time: new Date().toISOString(), json, size: json.length, hash: hashString(json) }
    const r = await tx('versions', 'readwrite', s => req(s.add(rec)))
    if (kind === 'auto') {
      const auto = (await this.versionIndex(docId)).filter(v => v.kind === 'auto')
      for (const v of surplusVersions(auto)) await this.deleteVersion(v.vid)
    }
    return r
  },
  async versionIndex(docId) {
    return tx(
      'versions',
      'readonly',
      s =>
        new Promise((resolve, reject) => {
          const list = []
          const cursor = s.index('docId').openCursor(IDBKeyRange.only(docId))
          cursor.onerror = () => reject(cursor.error)
          cursor.onsuccess = () => {
            const c = cursor.result
            if (!c) return resolve(list.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : a.vid - b.vid)))
            list.push(versionSummary(c.value))
            c.continue()
          }
        })
    )
  },
  async versions(docId) {
    return tx('versions', 'readonly', s => req(s.index('docId').getAll(docId))).then(a =>
      a.sort((x, y) => (x.time < y.time ? -1 : 1))
    )
  },
  async restoreBooks(entries) {
    const database = await db()
    await new Promise((resolve, reject) => {
      const tr = database.transaction(['docs', 'versions'], 'readwrite')
      tr.oncomplete = resolve
      tr.onabort = tr.onerror = () => reject(tr.error || new Error('השחזור לא נכתב'))
      try {
        for (const { draft, versions } of entries) {
          tr.objectStore('docs').add(draft)
          for (const v of versions)
            tr.objectStore('versions').add({
              docId: draft.docId,
              label: v.label,
              time: v.time,
              json: v.json,
              kind: 'restored',
              size: v.json.length,
              hash: hashString(v.json)
            })
        }
      } catch (err) {
        tr.abort()
        reject(err)
      }
    })
  },
  async getVersion(vid) {
    return tx('versions', 'readonly', s => req(s.get(vid)))
  },
  async deleteVersion(vid) {
    return tx('versions', 'readwrite', s => req(s.delete(vid)))
  }
}

// עם השרת המקומי – הטיוטות והגרסאות בדיסק (io/disk.js)
export function useDiskStore() {
  if (disk.on) Object.assign(store, driveStore)
}

// ---------- העדפות אישיות ----------
const PREFS_KEY = 'ktav-studio-prefs'
// העדפות – ברירות מחדל, בדיקת טיפוסים ומיגרציות. התקנה על גרסה ישנה לא מחזירה ערך שבור:
// ערך מסוג לא נכון או מחוץ לטווח חוזר לברירת המחדל, ושינויים בין גרסאות רצים פעם אחת (prefsVer).
export const PREF_DEFAULTS = {
  view: 'write',
  writeLayout: 'pages',
  writeByKind: true, // דפים או רציף לפי העימוד של החיבור (ui/shell/docview-state.js); false – התצוגה האחרונה
  writeDefaults: {}, // הבחירה האחרונה לכל סוג עימוד: print, book
  zoom: 1,
  fitSinglePage: true,
  fitWriting: true, // הקטנה אוטומטית בפיצול, בלי לדרוס זום ידני
  fillWriting: false, // אחרי הזזת המחיצה: דף הכתיבה ממלא את רוחב החלון שלו (ui/shell/workspace.js)
  pageZoom: 0.6,
  pageFit: true, // חלונית העימוד: העמודים ממלאים את רוחב החלונית גם כשמשנים את גודלה
  outline: true,
  rememberPlace: true,
  theme: 'light',
  look: 'office', // מראה הממשק: 'office' (סרגל ואייקונים כמו באופיס) או 'classic'
  uxSettings: true,
  uxNotes: true,
  uxPrint: true,
  uxNavigation: true,
  compactHistory: true,
  resumeRestore: true,
  isolateMeasure: true,
  verifyColumns: true,
  uxFiles: true,
  boundedDrafts: true,
  fullPrintLayout: true,
  lineAtoms: true,
  longBlocks: true,
  printedParity: true,
  uxReferences: true,
  wordFind: true, // חיפוש והחלפה עם כל האפשרויות של Word (ui/shell/findwords.js) – הגדרות › למפתחים
  familiarUi: true, // הממשק המוכר: מסך פתיחה לפי צורת הדף וסוגי ההערות של חיבור חדש (doc/notetypes.js)
  visualSurfaces: true,
  visualWorkspace: true,
  visualSettings: true,
  visualStyles: true,
  visualCommands: true,
  officeRibbon: true,
  visualRibbon: true,
  visualDialogs: true,
  visualForms: true,
  visualTop: true,
  visualPlaces: true,
  bracketNotes: null, // הבחירה האחרונה בחלון "סוגריים ← הערות": { kind, type }
  visualOffice: true, // צבעי Word בערכה הבהירה (styles/47-visual-office.css)
  visualStatus: true,
  statusShow: [], // פריטים שנוספו לשורת המצב, ופריטים שהוסתרו ממנה (ui/shell/statusmore.js)
  statusHide: [],
  visualLayoutDialogs: true,
  visualNoteDialogs: true,
  visualFileDialogs: true,
  visualPopups: true,
  lookLab: false, // המראה הניסיוני (11-office-lab.css) במקום 11-office.css – הגדרות › עיצוב הממשק
  fileScreen: 'auto', // "קובץ" כמסך מלא: 'auto' – בממשק המוכר כן; 'on' / 'off' – בחירת המשתמש
  fileWindow: false, // במראה אופיס: לשונית "קובץ" נפתחת כחלון מלא
  notesOnPage: true, // בתצוגת רושם כותבים בביאורים על הדף עצמו; false – בחלונית צפה
  onPageUI: false, // "כתיבה על הדף" גם בסוף בורר התבניות. במתג שבשורת המצב היא מוצגת תמיד
  ribbonTab: 'home',
  ribbonArrangement: 'previous', // סידור הרצועה (previous | studio); לא חלק מהחיבור
  ribbonRows: 0, // גובה הרצועה: שתיים או שלוש שורות כפתורים, אותו גובה בכל הלשוניות; 0 – לפי הסידור (rowCount ב־visual-flags.js)
  docTabs: 'title', // לשוניות המסמכים בממשק המוכר: בשורת הכותרת או מתחת לסרגל ('below')
  sideBars: true, // סרגלי אייקונים בצדדים שפותחים את החלוניות (ui/shell/sidebars.js)
  compactRibbon: true,
  ribbon: { hidden: [], order: {} },
  keys: {},
  openTabs: [],
  activeTab: null,
  startNew: false,
  startScreen: true, // בפתיחה: מסך עם מסמך חדש ואחרונים, במקום הלשוניות מהפעם הקודמת
  keptDrafts: [], // טיוטות שלא נשמרו לקובץ ועוד לא נפתחו מאז – מוצגות במסך הפתיחה
  autosaveMin: 5, // שמירה אוטומטית לקובץ, בדקות; 0 – כבויה (המתג שבשורת הכותרת)
  autosaveLast: 5, // הזמן שיחזור כשמדליקים את המתג
  draftMin: 10, // טיוטה בהקלדה רצופה, בדקות (io/fileops/drafts.js)
  spread: false,
  zoomFit: '', // הזום של חלון הכתיבה עוקב אחרי החלון: 'width', 'text' או 'page'; ריק – אחוז קבוע (ui/view/zoomfit.js)
  outlineTab: 'struct',
  pluginLeft: true, // חלוניות התוספים בצד שמאל, במקום העימוד (false – לשוניות בחלונית הצד)
  leftTab: 'pages', // מה מוצג בצד שמאל: 'pages' או 'plugin:<מזהה>'
  modules: {},
  noteInNote: 'on', // בתוך ביאור, הקיצור של סוג אחר פותח בו ביאור מהסוג הזה ('on') או חוזר למקום הכתיבה ('off')
  autoList: true,
  typing: {}, // תיקון אוטומטי ועיצוב בזמן ההקלדה: רק מה ששונה מברירת המחדל (editor/typing/prefs.js)
  newDocDesign: null, // הסגנונות, העמוד, הכותרות והגופן של כל מסמך חדש (doc/newdocdesign.js)
  styleSets: [], // ערכות סגנון ששמר המשתמש (doc/stylesets.js)
  pasteMenu: true,
  miniBar: true, // סרגל צף ליד טקסט שסומן בעכבר (ui/minibar/bar.js)
  pasteMode: 'match', // הדבקה מבחוץ בחיבורים חדשים: 'match' | 'keep' | 'text'
  recentFiles: [],
  authorName: '',
  pdfHint: true, // ההסבר על "שמירה כ־PDF" לפני חלון ההדפסה
  readSpeed: 1, // הקראה בקול: מהירות, וקול (שם; ריק – הראשון בעברית)
  readVoice: '',
  authorInitials: '', // ריק – ראשי התיבות של השם (doc/author.js)
  commentMarks: true, // הסימון הצהוב של הערות מגיה בטקסט
  trackView: 'all', // מעקב אחר שינויים: כל הסימונים ('all'), הנוסח הסופי ('final') או המקור ('original') – editor/track
  trackPrint: 'view', // הדפסה עם שינויים: כמו בתצוגה ('view') או תמיד הנוסח הסופי ('final')
  userTemplates: [],
  oldTemplates: false, // תבניות העימוד הישנות מוצעות גם בחיבור שלא משתמש בהן (הגדרות › עימוד ומדורים)
  newDocLayout: 'print', // חיבור חדש נפתח בפריסת הדפסה ('print') או בעימוד תורני ('torani')
  colAlign: 'button', // יישור טורים: בלחיצה ('button') או האיזון הקודם בזמן הכתיבה ('typing') – הגדרות › למפתחים
  colAutoAlign: false, // יישור טורים שקט כמה שניות אחרי שמפסיקים להקליד (חלון "טורים")
  notesRunIn: 'on', // עימוד הספר: ביאורים במדור "ברצף" – באותה שורה ('on') או כל ביאור בשורה חדשה ('off', הקודם) – הגדרות › למפתחים
  layoutEngine: 'lines', // מנוע העימוד: מנוע השורות ('lines', layout/lines) או הקודם ('book') – הגדרות › עימוד ומדורים
  colFinish: 'off', // יישור טורים (חלונית העימוד ועימוד הספר): לפי קו הבסיס, והפרש קטן מתחלק בין השורות ('on')
  spaceShrink: 'off', // מנוע השורות: כיווץ רווחים עד 20% בשורה מיושרת כדי שעוד מילה תיכנס ('on') – הגדרות › למפתחים
  bookFill: 'on', // עימוד הספר, בשני המנועים: בלי רווח ריק בין הגוף לביאורים – פיזור הרווח ומקום לכל המדורים ('on') או הקודם ('off')
  bookPair: 'on', // עימוד הספר, משנה ברורה: הזוג נגמר באותו קו ומרווח בין הטורים (layout.body.pairGap) או הקודם ('off')
  noteGaps: 'on', // עימוד הספר: מרווח מתחת לביאור הקצר בזוג, ובמנוע השורות גם בין ביאורים שלא ברצף ('on'), או הקודם ('off')
  bookSides: 'on', // עימוד הספר: שמות המדורים בראש פירושי הצד, ושורה שלפני מעבר שורה לא נמתחת ('on') או הקודם ('off')
  mbLook: 'on', // תבנית משנה ברורה: שורות אחרונות במרכז, הזחה בביאור הארוך וכותרת עם הסימן והעמוד ('plain'), וגם מידות של ספר מודפס ('on'), או הקודמת ('off')
  linesSides: 'on', // מנוע השורות מעמד גם גמרא ושולחן ערוך ('on', layout/lines/around.js), או שהם עוברים למנוע הקודם ('off') – הגדרות › למפתחים
  longParts: 'on', // עימוד הספר: קטע ארוך בלי רווחים ושרשרת "שמור עם הבאה" ארוכה מעמוד – מתחלקים ('on') או כמו קודם ('off') – הגדרות › למפתחים
  // חלונית העימוד – מתי מתעדכנת אחרי שינוי בטקסט: מיד ('change'), אחרי הפסקה בכתיבה ('pause'), בשמירה ('save'), רק בכפתור
  // הרענון ('button') או לפי המהירות ('auto': מיד, ובחיבור גדול במנוע הקודם – אחרי הפסקה ארוכה)
  paneRefresh: 'auto',
  // וכמה: עד העמוד שעל המסך ('visible'; השאר – בגלילה, ברענון ולפני הדפסה), כך רק בחיבור גדול ('visibleBig') או הכל ('all')
  paneScope: 'visibleBig',
  // שפת הממשק – מילון ב־ui/i18n; החיבור עצמו לא מתורגם
  uiLang: 'he',
  bookColAlign: true, // עימוד הספר: יישור טורי הגוף וקטע ברצף שנחתך מיושר לשני הצדדים (true) או כמו קודם – הגדרות › למפתחים
  colGrid: 'on', // מנוע השורות: השורות בטורי הגוף זו מול זו, והרווח בין פסקאות מתעגל לשורות ('on') או הקודם ('off') – הגדרות › למפתחים
  colLines: 'on', // מנוע השורות, טורי הגוף: שבירת שורות שמשווה את הרווחים בין המילים בפסקה ('on') או כמה שנכנס בכל שורה, כמו קודם ('off') – הגדרות › למפתחים
  soloNotes: 'cols', // עימוד הספר: מדור יחיד בעמוד – כותרת באמצע ושני טורים ('cols') או הקודם ('wide') – הגדרות › למפתחים
  colPages: 'part', // חישוב העמודים בטורים אחרי שינוי: מהמקום שהשתנה ('part') או כל החיבור בכל שינוי ('full') – הגדרות › למפתחים
  colEstimate: 'safe', // העמודים בטורים: ההערכה עם מרווח ביטחון ('safe') או ניסיוני – כל עמוד נבדק בבלוק טורים משלו ('exact') – הגדרות › למפתחים
  keyTips: true, // רמזי מקשים בסרגל בלחיצה על Alt לבד (ui/view/keytips.js)
  ruler: false, // הסרגל מעל הדף (תצוגה › סרגל)
  tableGridlines: true, // קווי עזר על המסך בטבלה בלי גבולות (commands/tableborders.js)
  printVia: 'browser', // הדפסה דרך PDF עם תצוגה מקדימה ('pdf') או חלון ההדפסה של הדפדפן ('browser') – הגדרות › כתיבה
  paneExtras: false, // בחלונית הצד גם "הערות" (הערות מגיה) ו"משוב" – הגדרות › ממשק; פתיחה מפקודה מציגה אותן בכל מקרה
  plPane: 'sheets', // חלונית העימוד בפריסת הדפסה: העמודים כמו שיודפסו ('sheets') או הסבר בלבד ('note') – הגדרות › למפתחים
  wordBar: true, // הפס הצהוב "מצב תאימות" מעל מסמך Word
  ktavBar: true, // הפס הצהוב מעל חיבור ‎.ktav: הפורמט לא נתמך ב־Word
  leafletBar: true, // הפס הצהוב "מצב ניסיוני" מעל עלון
  hugePages: false, // חיבור גדול נפתח בתצוגת דפים בלי אזהרה
  wordPages: false, // "עמודי Word" נבחרה בחלון הכתיבה
  wordLayout: false // ניסיוני: עימוד תורני של מסמך Word פתוח (docs/word-layout.md) – הגדרות › למפתחים
}
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v)
const num = (lo, hi) => v => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi
const PREF_CHECKS = {
  view: v => ['write', 'pages', 'notes', 'split'].includes(v),
  writeLayout: v => ['flow', 'pages'].includes(v),
  writeByKind: v => typeof v === 'boolean',
  writeDefaults: v => isObj(v) && Object.values(v).every(m => m === 'flow' || m === 'pages'),
  noteOpen: v => ['line', 'popup', 'inline', 'paragraph', 'panel'].includes(v), // איפה הביאורים נפתחים (ui/shell/docview.js)
  zoom: num(0.2, 5),
  zoomFit: v => ['', 'width', 'text', 'page'].includes(v),
  fitSinglePage: v => typeof v === 'boolean',
  fitWriting: v => typeof v === 'boolean',
  fillWriting: v => typeof v === 'boolean',
  pageZoom: num(0.05, 5),
  outline: v => typeof v === 'boolean',
  rememberPlace: v => typeof v === 'boolean',
  compactRibbon: v => typeof v === 'boolean',
  startNew: v => typeof v === 'boolean',
  startScreen: v => typeof v === 'boolean',
  keptDrafts: v => Array.isArray(v) && v.every(x => typeof x === 'string'),
  spread: v => typeof v === 'boolean',
  pageFit: v => typeof v === 'boolean',
  theme: v => typeof v === 'string' && v.length < 40,
  look: v => v === 'office' || v === 'classic',
  uxSettings: v => typeof v === 'boolean',
  uxNotes: v => typeof v === 'boolean',
  uxPrint: v => typeof v === 'boolean',
  uxNavigation: v => typeof v === 'boolean',
  compactHistory: v => typeof v === 'boolean',
  resumeRestore: v => typeof v === 'boolean',
  isolateMeasure: v => typeof v === 'boolean',
  verifyColumns: v => typeof v === 'boolean',
  uxFiles: v => typeof v === 'boolean',
  boundedDrafts: v => typeof v === 'boolean',
  fullPrintLayout: v => typeof v === 'boolean',
  lineAtoms: v => typeof v === 'boolean',
  longBlocks: v => typeof v === 'boolean',
  printedParity: v => typeof v === 'boolean',
  uxReferences: v => typeof v === 'boolean',
  wordFind: v => typeof v === 'boolean',
  familiarUi: v => typeof v === 'boolean',
  visualSurfaces: v => typeof v === 'boolean',
  visualWorkspace: v => typeof v === 'boolean',
  visualSettings: v => typeof v === 'boolean',
  visualStyles: v => typeof v === 'boolean',
  visualCommands: v => typeof v === 'boolean',
  officeRibbon: v => typeof v === 'boolean',
  visualRibbon: v => typeof v === 'boolean',
  visualDialogs: v => typeof v === 'boolean',
  visualForms: v => typeof v === 'boolean',
  visualTop: v => typeof v === 'boolean',
  visualPlaces: v => typeof v === 'boolean',
  bracketNotes: v => !v || (typeof v === 'object' && typeof v.kind === 'string' && typeof v.type === 'string'),
  visualOffice: v => typeof v === 'boolean',
  visualStatus: v => typeof v === 'boolean',
  statusShow: v => Array.isArray(v) && v.every(k => typeof k === 'string'),
  statusHide: v => Array.isArray(v) && v.every(k => typeof k === 'string'),
  visualLayoutDialogs: v => typeof v === 'boolean',
  visualNoteDialogs: v => typeof v === 'boolean',
  visualFileDialogs: v => typeof v === 'boolean',
  visualPopups: v => typeof v === 'boolean',
  lookLab: v => typeof v === 'boolean',
  fileScreen: v => ['auto', 'on', 'off'].includes(v),
  fileWindow: v => typeof v === 'boolean',
  notesOnPage: v => typeof v === 'boolean',
  onPageUI: v => typeof v === 'boolean',
  ribbonTab: v => typeof v === 'string',
  ribbonArrangement: v => v === 'studio' || v === 'previous',
  ribbonRows: v => v === 0 || v === 2 || v === 3,
  sideBars: v => typeof v === 'boolean',
  docTabs: v => v === 'below' || v === 'title',
  outlineTab: v => typeof v === 'string',
  notebook: v => isObj(v) && typeof v.root === 'string' && typeof v.section === 'string', // המחברת והמקטע האחרונים
  pluginLeft: v => typeof v === 'boolean',
  leftTab: v => typeof v === 'string',
  ribbon: v => isObj(v) && Array.isArray(v.hidden) && isObj(v.order),
  keys: v => isObj(v) && Object.values(v).every(x => typeof x === 'string'),
  openTabs: v => Array.isArray(v) && v.every(x => typeof x === 'string'),
  activeTab: v => v === null || typeof v === 'string',
  autosaveMin: v => [0, 1, 2, 5, 10, 15].includes(v),
  autosaveLast: v => [1, 2, 5, 10, 15].includes(v),
  draftMin: v => [1, 2, 5, 10, 15].includes(v),
  modules: v => isObj(v) && Object.values(v).every(x => typeof x === 'boolean'),
  autoList: v => typeof v === 'boolean',
  typing: isObj, // תיקון ועיצוב בזמן ההקלדה (editor/typing/prefs.js)
  newDocDesign: v => v === null || (isObj(v) && Object.values(v).every(isObj)),
  styleSets: v => Array.isArray(v) && v.every(isObj),
  pasteMenu: v => typeof v === 'boolean',
  miniBar: v => typeof v === 'boolean',
  pasteMode: v => ['match', 'keep', 'text'].includes(v),
  recentFiles: v => Array.isArray(v) && v.every(f => f && typeof f.path === 'string' && typeof f.time === 'number'),
  authorName: v => typeof v === 'string' && v.length <= 80, // שם המגיה בהערות
  pdfHint: v => typeof v === 'boolean',
  readSpeed: num(0.3, 4),
  readVoice: v => typeof v === 'string' && v.length <= 200,
  authorInitials: v => typeof v === 'string' && v.length <= 9,
  commentMarks: v => typeof v === 'boolean',
  trackView: v => ['all', 'final', 'original'].includes(v),
  trackPrint: v => v === 'view' || v === 'final',
  userTemplates: v => Array.isArray(v) && v.every(isTemplateRecord),
  sideWidth: num(100, 3000),
  writeFrac: num(0.05, 0.95),
  newDocLayout: v => v === 'print' || v === 'torani',
  colAlign: v => v === 'button' || v === 'typing',
  colAutoAlign: v => typeof v === 'boolean',
  plPane: v => v === 'sheets' || v === 'note',
  wordBar: v => typeof v === 'boolean',
  ktavBar: v => typeof v === 'boolean',
  leafletBar: v => typeof v === 'boolean',
  hugePages: v => typeof v === 'boolean',
  wordPages: v => typeof v === 'boolean',
  wordLayout: v => typeof v === 'boolean',
  ruler: v => typeof v === 'boolean',
  viewGrid: v => typeof v === 'boolean',
  tableGridlines: v => typeof v === 'boolean',
  printVia: v => v === 'pdf' || v === 'browser',
  paneExtras: v => typeof v === 'boolean',
  oldTemplates: v => typeof v === 'boolean',
  notesRunIn: v => v === 'on' || v === 'off',
  noteInNote: v => v === 'on' || v === 'off',
  colFinish: v => v === 'on' || v === 'off',
  bookFill: v => v === 'on' || v === 'off',
  bookPair: v => v === 'on' || v === 'off',
  spaceShrink: v => v === 'on' || v === 'off',
  noteGaps: v => v === 'on' || v === 'off',
  bookSides: v => v === 'on' || v === 'off',
  mbLook: v => v === 'on' || v === 'plain' || v === 'off',
  linesSides: v => v === 'on' || v === 'off',
  longParts: v => v === 'on' || v === 'off',
  layoutEngine: v => v === 'book' || v === 'lines',
  paneRefresh: v => ['auto', 'change', 'pause', 'save', 'button'].includes(v),
  paneScope: v => ['visible', 'visibleBig', 'all'].includes(v),
  uiLang: v => typeof v === 'string' && /^[a-z]{2}$/.test(v),
  bookColAlign: v => typeof v === 'boolean',
  colGrid: v => v === 'on' || v === 'off',
  colLines: v => v === 'on' || v === 'off',
  soloNotes: v => v === 'cols' || v === 'wide',
  colEstimate: v => v === 'exact' || v === 'safe',
  colPages: v => v === 'part' || v === 'full',
  ribbonCustom: isObj,
  uiSets: isObj,
  uiSet: v => typeof v === 'string' // עיצוב הממשק וערכות עיצוב
}
// מיגרציה לכל שינוי: רצה פעם אחת על העדפות ישנות. בחירה מכוונת של המשתמש נשמרת; רק ערך שבור מתוקן.
/** @type {Array<[number, (p: any) => void]>} */
const PREF_MIGRATIONS = [
  // קיצורים מותאמים ריקים או כפולים (מגרסאות ישנות) הסתירו את הקיצור המקורי של הפקודה
  [
    1,
    p => {
      if (isObj(p.keys))
        for (const [k, v] of Object.entries(p.keys)) if (typeof v !== 'string' || !v.trim()) delete p.keys[k]
    }
  ],
  // סדר הקבוצות בסרגל נשמר במערך, ו־JSON מוחק שדות של מערך – לכן הסדר לא נשמר. עכשיו אובייקט לפי לשונית
  [
    2,
    p => {
      if (isObj(p.ribbon) && Array.isArray(p.ribbon.order)) p.ribbon.order = {}
    }
  ],
  // משתמש חדש (בלי העדפות בכלל) – הביאורים נפתחים מתחת לפסקה (החלטת המשתמש). משתמש קיים – כמו שהיה לו (ui/shell/docview.js noteOpenPref)
  [
    3,
    p => {
      if (!Object.keys(p).length) p.noteOpen = 'paragraph'
    }
  ],
  // מסך הפתיחה הוא ברירת המחדל, חוץ ממי שבחר לפתוח תמיד בחיבור חדש וריק
  [
    4,
    p => {
      if (p.startNew === true && !('startScreen' in p)) p.startScreen = false
    }
  ],
  // חלונית העימוד מתעדכנת מעצמה. "רק בלחיצה" היה ברירת המחדל ונשמר אצל כולם, ולכן אי אפשר להבדיל בינו לבין בחירה
  [
    5,
    p => {
      if (p.paneRefresh === 'button') delete p.paneRefresh
    }
  ],
  // החלונית מעמדת הכל ומיד, ומוגבלת רק בחיבור גדול במנוע הקודם. גם כאן ברירת המחדל הקודמת נשמרה אצל כולם
  [
    6,
    p => {
      if (p.paneRefresh === 'pause') delete p.paneRefresh
      if (p.paneScope === 'visible') delete p.paneScope
    }
  ],
  // גובה הסרגל לפי הסידור. שתי שורות היו ברירת המחדל ונשמרו אצל כולם
  [
    7,
    p => {
      if (p.ribbonRows === 2) delete p.ribbonRows
    }
  ],
  // דפים או רציף לפי סוג העימוד. מי שכתב ברצף ממשיך כך גם בפריסת הדפסה.
  // גמרא ושולחן ערוך עוברים למנוע השורות; "כבוי" היה ברירת המחדל בגרסאות הניסיון ונשמר גם בלי בחירה
  [
    8,
    p => {
      if (p.writeLayout === 'flow') p.writeDefaults ??= { print: 'flow' }
      if (p.linesSides === 'off') delete p.linesSides
    }
  ],
  // הדפסה: חלון הדפדפן לכולם, גם למי שבחר אחרת. מי שבוחר שוב PDF – נשאר איתו
  [
    9,
    p => {
      delete p.printVia
    }
  ]
]
export const PREFS_VERSION = PREF_MIGRATIONS.length ? PREF_MIGRATIONS[PREF_MIGRATIONS.length - 1][0] : 0
/** @param {any} raw */
export function checkPrefs(raw) {
  const p = isObj(raw) ? { ...raw } : {}
  const fixed = []
  const ver = typeof p.prefsVer === 'number' ? p.prefsVer : 0
  for (const [v, run] of PREF_MIGRATIONS)
    if (v > ver) {
      try {
        run(p)
      } catch (e) {
        fixed.push('migration ' + v)
      }
    }
  for (const [k, ok] of Object.entries(PREF_CHECKS)) {
    if (!(k in p)) continue
    let good = false
    try {
      good = ok(p[k])
    } catch (e) {}
    if (!good) {
      fixed.push(k)
      if (k in PREF_DEFAULTS) p[k] = structuredClone(PREF_DEFAULTS[k])
      else delete p[k]
    }
  }
  if (ver < PREFS_VERSION && Object.keys(p).length) fixed.push('ver ' + ver + '→' + PREFS_VERSION)
  p.prefsVer = PREFS_VERSION
  return { prefs: { ...structuredClone(PREF_DEFAULTS), ...p }, fixed }
}
export let prefsFixed = []
export function loadPrefs() {
  let p = {}
  prefsFixed = [] // כל טעינה מתחילה מרשימה ריקה
  try {
    p = JSON.parse(ls.getItem(PREFS_KEY) || '{}')
  } catch (e) {
    prefsFixed = ['parse']
  }
  const r = checkPrefs(p)
  prefsFixed = [...prefsFixed, ...r.fixed]
  return r.prefs
}
// איפוס ההעדפות (מההגדרות): הכול לברירת המחדל, חוץ מהלשוניות הפתוחות ומה שכבר ראו (סיור, מה חדש)
export function resetPrefs(p) {
  acceptPref(p, 'view')
  acceptPref(p, 'outline')
  const keep = {
    openTabs: p.openTabs,
    keptDrafts: p.keptDrafts || [],
    activeTab: p.activeTab,
    seenVersion: p.seenVersion,
    toured: p.toured,
    ...(p.uiSets ? { uiSets: p.uiSets } : {})
  } // ערכות העיצוב נשמרות
  for (const k of Object.keys(p)) delete p[k]
  Object.assign(p, structuredClone(PREF_DEFAULTS), keep, { prefsVer: PREFS_VERSION })
  return p
}
export function savePrefs(p) {
  try {
    ls.setItem(PREFS_KEY, JSON.stringify(persistentPrefs(p)))
  } catch (e) {
    console.warn('savePrefs: ההעדפות לא נשמרו', e)
  }
}

// ---------- סימון ריצה (לזיהוי סגירה לא תקינה) ----------
export function markRunning() {
  let prev = null
  try {
    prev = ls.getItem('ktav-studio-running')
  } catch (e) {}
  try {
    ls.setItem('ktav-studio-running', new Date().toISOString())
  } catch (e) {}
  window.addEventListener('pagehide', () => {
    try {
      ls.removeItem('ktav-studio-running')
    } catch (e) {}
  })
  return prev
}

// ---------- גישה לקבצים ----------
export function canFS() {
  try {
    return 'showSaveFilePicker' in window && window.self === window.top
  } catch (e) {
    return false
  }
}

// הדפדפן כותב לקובץ זמני עד הסגירה. גם המפעיל בודק את הקובץ שוב רגע לפני ההחלפה.
export async function writeVerified(handle, blob, expected, check, verify) {
  const w = handle.disk ? await handle.createWritable(expected) : await handle.createWritable()
  try {
    await check()
    await w.write(blob)
    // DiskHandle performs its compare-and-replace in the host. Browser
    // streams (also across realms) stage writes until close, so recheck first.
    if (!handle.disk && typeof w.abort === 'function') await check()
    await w.close()
  } catch (e) {
    try {
      await w.abort?.()
    } catch {}
    throw e
  }
  const file = await handle.getFile()
  if (!(await verify(file))) throw new Error('האימות נכשל: התוכן שנקרא מהקובץ שונה מהתוכן שנכתב')
  return file
}

export async function writeHandle(handle, text, expected = null, check = async () => {}) {
  await writeVerified(
    handle,
    new Blob([text], { type: 'application/json' }),
    expected,
    check,
    async file => (await file.text()) === text
  )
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
  setTimeout(() => {
    URL.revokeObjectURL(a.href)
    a.remove()
  }, 2000)
}

export function pickFileInput(accept) {
  return new Promise(resolve => {
    const inp = document.createElement('input')
    inp.type = 'file'
    inp.accept = accept
    inp.oncancel = () => resolve(null)
    inp.onchange = () => resolve(inp.files[0] || null)
    inp.click()
  })
}
