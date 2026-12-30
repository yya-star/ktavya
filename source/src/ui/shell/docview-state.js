// התצוגה של חלון הכתיבה נשמרת לכל חיבור – מחוץ לקובץ:
// צורת הדף (writeLayout: pages|flow), איפה הביאורים נפתחים (noteOpen) ומה סגור בתצוגה בזרימה (closed).
// באחסון המקומי לפי docId, כמו זכירת מקום הכתיבה (editor/place.js). במפעיל של Windows ‏ls נשמר בדיסק דרך השרת.
// userPrefs.prefs מחזיק את התצוגה הפעילה, והיא גם ברירת המחדל לחיבור שעוד לא נפתח ("התצוגה האחרונה", כמו ב־Word).
// החלפת תצוגה לא מסמנת את החיבור כלא שמור.
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { ls } from '../../io/disk.js'

export const NOTE_OPEN = ['line', 'popup', 'inline', 'paragraph', 'panel']
const key = id => 'ktav-studio-view-' + id
const plain = () => !docState.meta?.word && !docState.meta?.leaflet

// בלי בחירה לחיבור עצמו, צורת הדף לפי העימוד והגודל שלו: פריסת הדפסה, עימוד בסיסי וכל חיבור קטן – דפים; חיבור גדול
// בתבנית אחרת – ברצף, כי כל הקשה בו מעמדת הרבה דפים, והם מוצגים גם בחלונית העימוד. בחירה של המשתמש נשמרת לחיבור, וגם לחיבורים הבאים מאותו סוג (prefs.writeDefaults).
// prefs.writeByKind = false – התצוגה האחרונה, בלי קשר לעימוד
const byKind = () => userPrefs.prefs.writeByKind !== false
/** @returns {'print' | 'book'} */
export const layoutKind = (meta = docState.meta) =>
  meta?.settings?.printLayout === true && meta.settings.plPaginate !== 'template' ? 'print' : 'book'
// תווים; כשלושים עמודים
export const SMALL_DOC_SIZE = 100000
const docSize = tab => ((tab === docState.tab && docState.view?.state.doc) || tab.state?.doc)?.content.size || 0
const kindLayout = (kind, size) =>
  userPrefs.prefs.writeDefaults?.[kind] || (kind === 'book' && size > SMALL_DOC_SIZE ? 'flow' : 'pages')

/** התצוגה שמתאימה לעימוד שנבחר עכשיו, או null כשהמשתמש כבר בחר תצוגה לחיבור הזה */
export function layoutForKind(tab = docState.tab) {
  if (!byKind() || !tab || !plain() || saved(tab)?.chosen) return null
  return layoutKind(tab.meta) === 'print' ? 'pages' : kindLayout('book', docSize(tab))
}

/** בחירה של המשתמש בדפים או ברצף */
export function chooseWriteLayout(mode, tab = docState.tab) {
  userPrefs.prefs.writeLayout = mode
  if (tab) tab.layoutChosen = true
  if (byKind() && tab && plain())
    userPrefs.prefs.writeDefaults = { ...userPrefs.prefs.writeDefaults, [layoutKind(tab.meta)]: mode }
}

function saved(tab) {
  try {
    const v = JSON.parse(ls.getItem(key(tab.docId)) || 'null')
    return v && typeof v === 'object' ? v : null
  } catch {
    return null
  }
}

/** הביאורים הסגורים בתצוגה בזרימה של הלשונית (Set של מזהים) */
export const closedNotes = (tab = docState.tab) => (tab ? tab.closedNotes || (tab.closedNotes = new Set()) : new Set())

/** במעבר ללשונית: התצוגה שהמשתמש בחר לחיבור, ואם לא בחר – לפי העימוד והגודל. מחזיר true אם צורת הדף השתנתה */
export function loadDocView(tab) {
  if (!tab || tab.meta?.word || tab.meta?.leaflet) return false
  const v = saved(tab)
  const before = userPrefs.prefs.writeLayout
  const layout = v?.writeLayout === 'pages' || v?.writeLayout === 'flow' ? v.writeLayout : null
  // העורך עוד מחזיק את החיבור הקודם, ולכן הגודל נלקח מהלשונית
  if (byKind() && !v?.chosen)
    userPrefs.prefs.writeLayout = kindLayout(layoutKind(tab.meta), tab.state?.doc.content.size || 0)
  else if (layout) userPrefs.prefs.writeLayout = layout
  if (v) {
    tab.layoutChosen = !!v.chosen
    if (NOTE_OPEN.includes(v.noteOpen)) userPrefs.prefs.noteOpen = v.noteOpen
    if (!tab.closedNotes && Array.isArray(v.closed))
      tab.closedNotes = new Set(v.closed.filter(x => typeof x === 'string'))
  }
  return before !== userPrefs.prefs.writeLayout
}

/** אחרי כל החלפת תצוגה: שמירה לחיבור הפעיל (ו־userPrefs.prefs כבר עודכן – ברירת המחדל הכללית) */
export function saveDocView(tab = docState.tab) {
  if (!tab || !plain()) return
  try {
    ls.setItem(
      key(tab.docId),
      JSON.stringify({
        writeLayout: userPrefs.prefs.writeLayout,
        chosen: tab.layoutChosen || undefined,
        noteOpen: noteOpenPref(),
        closed: [...closedNotes(tab)].slice(0, 5000)
      })
    )
  } catch {
    /* העדפה מקומית יכולה להיכשל בלי לפגוע בשמירת הקובץ */
  }
}

/** איפה הביאורים נפתחים (ברציף). בפעם הראשונה – מ־meta.settings.noteEdit של החיבור הפתוח, ואחרת 'line' */
export function noteOpenPref() {
  let m = userPrefs.prefs.noteOpen
  if (!NOTE_OPEN.includes(m)) {
    const old = docState.meta?.settings?.noteEdit
    m = NOTE_OPEN.includes(old) ? old : 'line'
    userPrefs.prefs.noteOpen = m
    userPrefs.savePrefs?.()
  }
  return m
}

/** החלפת "איפה הביאורים נפתחים" לחיבור הפעיל ולברירת המחדל */
export function setNoteOpen(m) {
  if (!NOTE_OPEN.includes(m)) return
  userPrefs.prefs.noteOpen = m
  userPrefs.savePrefs()
  saveDocView()
}

export const NOTE_OPEN_NAMES = {
  line: 'מתחת לשורה',
  popup: 'מרחפת',
  inline: 'בזרימה',
  paragraph: 'מתחת לפסקה',
  panel: 'חלונית בתחתית החלון'
}
