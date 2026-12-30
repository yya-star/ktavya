// המסמך והעורך: העורך של הגוף, החיבורים הפתוחים, הביאור הפתוח ומצב העריכה
export const docState = {
  view: null, // עורך הגוף
  tab: null, // החיבור הפעיל
  tabs: [],
  activeInner: null, // NoteView פתוח שבו נמצא המיקוד
  labels: new Map(), // nid -> {mark, label, n}
  labelsHeads: null, // הכותרות שלפי הן ממספרים ביאורים (editor/plugins.js)
  notePanel: null,
  lastSys: null, // המערכת האחרונה שבה נפתח ביאור (commands/keys.js)
  pendingReturn: null, // לאן חוזרים אחרי סגירת ביאור חדש (editor/notes/create.js)
  painterOn: false, // מברשת העיצוב פעילה (app/globalevents.js)
  fixedFmt: null, // "כתיבה בעיצוב קבוע" – { marks } כשהמתג דלוק (editor/fixedformat.js)
  noteStripTop: null, // רצועת ההערות המהירות (ui/notes/quicknotes.js)
  get meta() {
    return docState.tab && docState.tab.meta
  },
  sys(id) {
    return (
      (docState.meta && docState.meta.systems.find(s => s.id === id)) || {
        id,
        name: '?',
        markFmt: 'num',
        labelFmt: 'num',
        edit: 'popup',
        color: '#888'
      }
    )
  },
  // העורך שבו נמצא המשתמש כעת (גוף או הערה פתוחה)
  activeView() {
    const { activeInner, view } = docState
    const iv = activeInner?.innerView
    // עורך ביאור שכבר נסגר או נותק מהמסך לא נחשב עורך פעיל
    if (iv && (iv.isDestroyed || !iv.dom?.isConnected)) return view
    if (!iv) return view
    if (iv.hasFocus()) return iv
    if (document.activeElement?.closest?.('.ribbon,.dlg,.palette')) return iv
    if (!view.hasFocus()) return iv
    return view
  }
}
