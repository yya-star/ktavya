// התצוגה של חלון הכתיבה נשמרת לכל חיבור – מחוץ לקובץ (docs/WRITEVIEW-PLAN.md, החלטה 5):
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

/** הביאורים הסגורים בתצוגה בזרימה של הלשונית (Set של מזהים) */
export const closedNotes = (tab = docState.tab) => (tab ? tab.closedNotes || (tab.closedNotes = new Set()) : new Set())

/** במעבר ללשונית: התצוגה שנשמרה לחיבור, ואם אין – התצוגה הנוכחית (האחרונה). מחזיר true אם צורת הדף השתנתה */
export function loadDocView(tab) {
  if (!tab || tab.meta?.word || tab.meta?.leaflet) return false
  let v = null
  try {
    v = JSON.parse(ls.getItem(key(tab.docId)) || 'null')
  } catch {
    v = null
  }
  const before = userPrefs.prefs.writeLayout
  if (v && typeof v === 'object') {
    if (v.writeLayout === 'pages' || v.writeLayout === 'flow') userPrefs.prefs.writeLayout = v.writeLayout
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
