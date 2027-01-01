// @ts-check
// לשוניות: יצירה, מעבר, סגירה, יציאה מהיישום, כותרת החלון
import { disk } from '../disk.js'
import { TextSelection } from 'prosemirror-state'
import { loadDocView } from '../../ui/shell/docview.js'
import { schema } from '../../doc/schema.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { runtime } from '../../ctx/runtime.js'
import { events } from '../../ctx/events.js'
import { newDocMeta } from '../../doc/model.js'
import { colsFor } from '../../doc/sections.js'
import { orphanKey, fixIds } from '../../editor/plugins.js'
import { el, newId } from '../../util.js'
import { dialog, toast } from '../../ui/dom.js'
import { closeNote } from '../../editor/notes.js'
import { rememberPlace } from '../../editor/place.js'
import { saveDraft } from './drafts.js'
import { noteRecent } from './recent.js'
import { rememberTabs } from './session.js'
import { askChoice } from './choice.js'
import { saveCurrent, saving } from './save.js'
import { applyNewDocLayout } from '../../ui/pages/printlayout.js'
import { familiarUi } from '../../ui/shell/visual-flags.js'

// ניהול חיבורים פתוחים, שמירה, פתיחה, טיוטות וגרסאות

export { FSA } from './picker.js'

export function makeTab(doc, meta, opts = {}) {
  // מזהים חסרים/כפולים
  const st0 = editorHooks.makeState(doc, opts.orphans || [], meta)
  const tr = st0.tr
  let state = st0
  if (fixIds(st0.doc, tr)) state = st0.apply(tr)
  let st = editorHooks.makeState(state.doc, opts.orphans || [], meta)
  // חיבור חדש – הסמן בפסקה הריקה שאחרי הכותרת (מקום הכתיבה), לא בסוף הכותרת
  if (opts.atEnd) st = st.apply(st.tr.setSelection(TextSelection.atEnd(st.doc)).setMeta('addToHistory', false))
  return {
    docId: opts.docId || newId('d'),
    meta,
    metaSnapshot: JSON.stringify(meta),
    state: st,
    handle: opts.handle || null,
    fileName: opts.fileName || null,
    dirty: !!opts.dirty,
    // שינויים שלא נשמרו מהפעלה קודמת – לא נשמרים לקובץ אוטומטית עד שהמשתמש עורך בהפעלה הזאת (או שומר בעצמו)
    restoredDirty: !!(opts.restored && opts.dirty),
    restored: !!opts.restored,
    textSig: opts.textSig || null, // חתימת התוכן שנכתב לקובץ ‎.ktav (מהטיוטה, אחרי הפעלה מחדש)
    wordHash: opts.wordHash || null,
    fileStamp: opts.fileStamp || null, // תאריך וגודל של קובץ Word כפי שנשמר (נשמר גם בטיוטה)
    draftDirty: false,
    draftError: false,
    backupError: false,
    lastFileSave: null,
    lastDraftSave: null,
    lastAutoVersion: Date.now(),
    // חלונית הצד סגורה בחיבור חדש, עד שפותחים אותה (ui/shell/workspace.js)
    quietSide: !!opts.atEnd && familiarUi(),
    _keys: { orphanKey },
    lock: opts.lock || null, // מפתח ההצפנה של קובץ מוגן בסיסמה – רק בזיכרון (filepassword.js)
    locked: !!(opts.lock || opts.locked),
    wordPkg: opts.wordPkg || null,
    wordFile: opts.wordFile || null
  }
}

// כותרת החלון. אחרי קבלת קובץ מ"פתח באמצעות" נוסף לרגע ‎·<id>, אישור למפעיל שהחלון חי וקיבל את הקובץ
let titleBase = '',
  ack = null
export function setDocTitle(n) {
  titleBase = n
  document.title = n + ' – רושם' + (ack && Date.now() < ack.until ? ' ·' + ack.id : '')
}
export function ackOpen(id) {
  ack = { id, until: Date.now() + 3000 }
  setDocTitle(titleBase || docState.tab?.meta.title || 'רושם')
  setTimeout(() => {
    if (ack?.id === id) {
      ack = null
      setDocTitle(titleBase)
    }
  }, 3100)
}

export function emptyDoc(title = 'חיבור חדש') {
  return schema.nodes.doc.create(null, [
    schema.nodes.heading.create({ level: 1, id: newId() }, schema.text(title)),
    schema.nodes.paragraph.create({ id: newId() })
  ])
}

// חיבור חדש בממשק המוכר: דף ריק, בלי כותרת
export function blankDoc() {
  if (!familiarUi()) return emptyDoc()
  return schema.nodes.doc.create(null, [schema.nodes.paragraph.create({ id: newId() })])
}

// ---------- לשוניות ----------
export function addTab(tab, activate = true, persist = true) {
  docState.tabs.push(tab)
  if (activate) switchTab(tab)
  else events.emit('tabs')
  rememberTabs()
  if (persist) saveDraft(tab)
  if (!tab.restored) noteRecent(tab)
  return tab
}

// חיבור גדול מאוד (מאות עמודים) נפתח בחלון הכתיבה, בתצוגה הרציפה: עימוד כל הדפים בו (בחלונית העימוד,
// וגם בתצוגת הדפים של חלון הכתיבה – בטורים בכל שינוי) נמשך זמן רב, והתוכנה נראית תקועה.
// המשתמש יכול לבחור בתצוגת הדפים בכל זאת – מההודעה או מהכפתורים הרגילים. מחזיר true אם צורת חלון הכתיבה השתנתה
export const HUGE_DOC_SIZE = 700000
// בטורים כל שינוי מעמד את כל דפי הכתיבה – הסף נמוך יותר (בערך 100 עמודים)
export const HUGE_COLS_SIZE = 300000
export function hasColumns(doc, meta) {
  let cont = null,
    any = false
  doc.forEach(n => {
    if (any) return
    if (n.type.name === 'section_break') cont = n.attrs.cols ?? null
    if (colsFor(meta, n, cont) > 1) any = true
  })
  return any
}
/** חיבור שתצוגת הדפים בו כבדה (מעל הסף – נמוך יותר כשיש טורים). doc – בלשונית הפעילה: המצב שבעורך */
export function isHugeDoc(tab, doc = tab?.state?.doc) {
  if (!doc || doc.content.size <= HUGE_COLS_SIZE) return false
  return doc.content.size > HUGE_DOC_SIZE || hasColumns(doc, tab.meta)
}

/** הדפים של החיבור נפתחים בלי לשאול: כך נבחר לו, או לכל חיבור גדול */
const pagesAllowed = tab => tab.pagesAnyway || userPrefs.prefs.hugePages === true
function allowPages(tab, always) {
  tab.pagesAnyway = true
  if (!always) return
  userPrefs.prefs.hugePages = true
  userPrefs.savePrefs()
}

/** מעבר לתצוגת הדפים בחיבור גדול – אזהרה ובחירה (פעם אחת לחיבור, או תמיד). מחזיר true אם להמשיך */
export async function confirmHugePages(tab = docState.tab) {
  if (!tab || pagesAllowed(tab) || !isHugeDoc(tab, tab === docState.tab ? docState.view.state.doc : undefined))
    return true
  const v = await askChoice(
    'תצוגת דפים בחיבור גדול',
    'החיבור גדול מאוד. בתצוגת הדפים כל שינוי מעמד מחדש את הדפים, והכתיבה תהיה איטית מאוד. ' +
      'מומלץ לכתוב בתצוגה הרציפה, ולראות את העמודים בחלונית העימוד או בתצוגה המקדימה להדפסה. ' +
      '״פתח תמיד״ חל על כל חיבור גדול, ואפשר לבטל אותו בהגדרות › כתיבה.',
    [
      { label: 'להישאר בתצוגה הרציפה', value: 'flow', cls: 'pri' },
      { label: 'פתח בפעם הזאת', value: 'once' },
      { label: 'פתח תמיד', value: 'always' }
    ]
  )
  if (v !== 'once' && v !== 'always') return false
  allowPages(tab, v === 'always')
  return true
}

/** מחזיר מה להחליף בתצוגה, או null. סגירת החלונית היא של מי שקורא, אחרי שהחיבור כבר בעורך */
function guardHugeDoc(tab) {
  const view = userPrefs.prefs.view
  const pane = view === 'pages' || view === 'split'
  const pages = userPrefs.prefs.writeLayout === 'pages' && !tab.meta?.word && !tab.meta?.leaflet
  if (pagesAllowed(tab) || (!pane && !pages)) return null
  if (!isHugeDoc(tab)) return null
  if (pages) userPrefs.prefs.writeLayout = 'flow'
  const back = always => {
    allowPages(tab, always)
    if (pages) services.ui?.writeLayout?.('pages')
    if (pane) services.ui?.setView?.(view)
  }
  setTimeout(
    () =>
      toast(
        'החיבור גדול מאוד, ולכן הוא נפתח בתצוגה הרציפה. בתצוגת הדפים העימוד שלו נמשך זמן רב. לפתוח בתצוגת דפים?',
        [
          { label: 'פתח בפעם הזאת', run: () => back(false) },
          { label: 'פתח תמיד', run: () => back(true) }
        ],
        12000
      ),
    0
  )
  return { pane, pages }
}

export function switchTab(tab) {
  editorHooks.openBox?.close(false)
  if (docState.tab && docState.tab !== tab) rememberPlace()
  if (docState.activeInner) closeNote(docState.activeInner)
  if (docState.tab && docState.tab !== tab) {
    docState.tab.state = docState.view.state
    if (docState.tab.draftDirty) saveDraft(docState.tab)
  }
  docState.tab = tab
  // מסמך ריק שנפתח מאחורי מסך הפתיחה ולא נגעו בו מפנה את מקומו
  const blank = docState.tabs.findIndex(t => t.placeholder && t !== tab)
  if (blank >= 0) docState.tabs.splice(blank, 1)
  let layoutChanged = loadDocView(tab) // התצוגה שנשמרה לחיבור הזה (מחוץ לקובץ)
  const huge = guardHugeDoc(tab)
  if (huge?.pages) layoutChanged = true
  editorHooks.applyDocCSS()
  // מצב חדש עם המטא של החיבור הזה
  // עם תצוגות צמתים חדשות, בציור אחד: בחיבור ארוך כל ציור של הטקסט נמשך שניות
  editorHooks.refreshNodeViews(tab.state)
  // רק עכשיו: החלפת התצוגה מעדכנת את העורך, והמצב שבו נרשם בלשונית הפעילה
  if (huge?.pane) services.ui?.setView?.('write')
  docState.view.dispatch(docState.view.state.tr.setMeta('metaChanged', true).setMeta('addToHistory', false))
  userPrefs.prefs.activeTab = tab.docId
  userPrefs.savePrefs()
  events.emit('tabs')
  events.emit('tab')
  events.emit('meta')
  events.emit('doc')
  if (layoutChanged) services.ui?.applyLayout?.()
  setDocTitle(tab.meta.title)
}

// סגירת לשונית עם שינויים – שמירה / סגירה בלי לשמור / ביטול. טיוטה במחשב אינה שמירה לקובץ.
// כשל בכתיבה, ביטול חלון הקובץ או ביטול – הלשונית נשארת פתוחה.
export async function closeTab(tab, opts = {}) {
  if (saving.has(tab)) {
    toast('שמירה כבר מתבצעת בחיבור הזה')
    return false
  }
  if (tab === docState.tab) editorHooks.openBox?.close(false)
  const revision = tab.revision || 0
  if (tab.dirty && !opts.force) {
    if (tab !== docState.tab) switchTab(tab)
    await saveDraft(tab)
    const choice = await askChoice('לשמור את השינויים?', closeText(tab), [
      { label: 'שמירה', value: 'save', cls: 'pri' },
      { label: 'סגירה בלי לשמור', value: 'discard' }
    ])
    if (!choice) return false
    if (choice === 'save' && !(await saveForClose(tab))) return false
  }
  const saved = await saveDraft(tab)
  if (!saved && tab.dirty && !opts.force) {
    toast('הסגירה בוטלה כי לא ניתן לשמור טיוטה. שמרו את החיבור לקובץ ונסו שוב.')
    return false
  }
  if (saving.has(tab) || ((tab.revision || 0) !== revision && tab.dirty)) return false
  const i = docState.tabs.indexOf(tab)
  if (i < 0) return true
  docState.tabs.splice(i, 1)
  if (!docState.tabs.length) addTab(makeTab(blankDoc(), applyNewDocLayout(newDocMeta()), { atEnd: true }))
  else if (docState.tab === tab) switchTab(docState.tabs[Math.max(0, i - 1)])
  rememberTabs()
  events.emit('tabs')
  events.emit('tab-closed', tab)
  return true
}

function closeText(tab) {
  const kind = tab.meta.word ? 'מסמך Word (‎.docx)' : tab.meta.leaflet ? 'עלון (‎.alon)' : 'חיבור (‎.ktav)'
  const where = tab.handle
    ? `השמירה תיכתב לקובץ ״${tab.fileName}״.`
    : tab.downloaded
      ? 'החיבור נשמר עד עכשיו רק כהורדה – כדאי לבחור קובץ קבוע.'
      : 'עוד לא נבחר קובץ – ייפתח חלון ״שמירה בשם״.'
  const draft = tab.draftError
    ? 'שמירת הטיוטה נכשלה. אם הניסיון הבא ייכשל, הלשונית תישאר פתוחה.'
    : 'טיוטה נשמרת במחשב. מומלץ לשמור גם לקובץ.'
  return `ב״${tab.meta.title}״ (${kind}) יש שינויים שלא נשמרו לקובץ. ${where} ${draft}`
}

// הורדה אינה אישור לכתיבה. הלשונית נשארת פתוחה עד שהמשתמש מאשר סגירה.
async function saveForClose(tab) {
  if (saving.has(tab)) {
    toast('שמירה כבר מתבצעת בחיבור הזה')
    return false
  }
  const r = await saveCurrent(tab)
  if (r === 'download')
    toast(`״${tab.meta.title}״ נשלח להורדה בלבד (לא נשמר במקום קבוע). בדקו את תיקיית ההורדות.`, [], 9000)
  return r === 'file' && !tab.dirty
}

// יציאה מרושם – כל המסמכים עם השינויים ברשימה אחת
export function dirtyTabs() {
  return docState.tabs.filter(t => t.dirty)
}
export async function exitApp() {
  editorHooks.openBox?.close(false)
  if (docState.tab) docState.tab.state = docState.view.state
  if (docState.tabs.some(t => saving.has(t))) {
    toast('שמירה עדיין מתבצעת')
    return false
  }
  const dirty = dirtyTabs()
  const approved = new Map(dirty.map(t => [t, t.revision || 0]))
  if (dirty.length) {
    // כמה מסמכים: לכל אחד תיבה – שומרים רק את המסומנים; השאר נשארים כטיוטה במחשב, כמו "יציאה בלי לשמור"
    const many = dirty.length > 1
    const keep = new Set(dirty)
    const list = el(
      'ul',
      {
        class: 'exit-list',
        style: { margin: '8px 0', paddingInlineStart: many ? '0' : '20px', listStyle: many ? 'none' : null }
      },
      ...dirty.map(t => {
        const name = t.meta.title + (t.handle ? ` – ${t.fileName}` : ' – עוד לא נשמר לקובץ')
        if (!many) return el('li', {}, name)
        const box = el('input', { type: 'checkbox', checked: true })
        box.onchange = () => (box.checked ? keep.add(t) : keep.delete(t))
        return el('li', {}, el('label', {}, box, ' ', name))
      })
    )
    const choice = await new Promise(res => {
      let done = false
      const fin = v => {
        if (!done) {
          done = true
          res(v)
        }
      }
      dialog({
        title: 'יציאה מרושם',
        size: 'small',
        body: el(
          'div',
          { style: { lineHeight: 1.6 } },
          many
            ? `ב־${dirty.length} מסמכים יש שינויים שלא נשמרו לקובץ. סמנו את המסמכים לשמירה:`
            : 'במסמך הזה יש שינויים שלא נשמרו לקובץ:',
          list,
          many ? el('div', { class: 'hint' }, 'מסמך שלא סומן לא נשמר לקובץ; השינויים שלו נשארים כטיוטה במחשב.') : null
        ),
        buttons: [
          { label: many ? 'שמירת המסומנים ויציאה' : 'שמירה ויציאה', cls: 'pri', click: () => fin('save') },
          { label: 'יציאה בלי לשמור', click: () => fin('discard') },
          { label: 'ביטול', click: () => fin(null) }
        ],
        onClose: () => fin(null)
      })
    })
    if (!choice) return false
    if (choice === 'save')
      for (const t of dirty.filter(x => keep.has(x))) {
        switchTab(t)
        if (!(await saveForClose(t))) {
          toast(`היציאה בוטלה: ״${t.meta.title}״ לא נשמר.`, [], 7000)
          return false
        }
      }
  }
  // Serialize large documents one at a time to bound peak memory during exit.
  let failed = null
  for (const tab of [...docState.tabs]) {
    if (!(await saveDraft(tab)) && tab.dirty && docState.tabs.includes(tab)) failed ??= tab
  }
  if (failed) {
    if (docState.tab !== failed) switchTab(failed)
    toast('היציאה בוטלה. טיוטת ״' + failed.meta.title + '״ לא נשמרה. שמרו לקובץ או נסו שוב.', [], 8000)
    return false
  }
  if (disk.on) await (await import('../foldercopy.js')).copiesBeforeExit()
  if (docState.tabs.some(t => saving.has(t) || (t.dirty && approved.get(t) !== (t.revision || 0)))) {
    toast('נוספו שינויים בזמן היציאה. בדקו אותם לפני הסגירה.')
    return false
  }
  runtime.exiting = true
  window.close()
  // אם הדפדפן לא מרשה לסגור את החלון מתוך הדף
  setTimeout(() => {
    if (runtime.exiting && !document.hidden && !('__ktavyaBeforeClose' in window)) {
      runtime.exiting = false
      toast('אפשר לסגור את החלון (X).', [], 7000)
    }
  }, 400)
  return true
}
