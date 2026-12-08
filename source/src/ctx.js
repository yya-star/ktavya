// הקשר משותף של היישום (נמלא ב-main.js)
export const app = {
  view: null,            // עורך הגוף
  tab: null,             // החיבור הפעיל
  tabs: [],
  prefs: null,           // העדפות אישיות
  activeInner: null,     // NoteView פתוח שבו נמצא המיקוד
  labels: new Map(),     // nid -> {mark, label, n}
  notePanel: null,
  listeners: {},
  on(ev, f) { (this.listeners[ev] = this.listeners[ev] || []).push(f) },
  emit(ev, ...a) { for (const f of this.listeners[ev] || []) try { f(...a) } catch (e) { console.error(e) } },
  get meta() { return this.tab && this.tab.meta },
  sys(id) { return (this.meta && this.meta.systems.find(s => s.id === id)) || { id, name: '?', markFmt: 'num', labelFmt: 'num', edit: 'popup', color: '#888' } },
  // העורך שבו נמצא המשתמש כעת (גוף או הערה פתוחה)
  activeView() {
    // 2.11: עורך ביאור שכבר נסגר או נותק מהמסך לא נחשב עורך פעיל
    const iv = this.activeInner?.innerView
    if (iv && (iv.isDestroyed || !iv.dom?.isConnected)) return this.view
    if (this.activeInner && this.activeInner.innerView && this.activeInner.innerView.hasFocus()) return this.activeInner.innerView
    if (this.activeInner && this.activeInner.innerView && document.activeElement && document.activeElement.closest && document.activeElement.closest('.ribbon,.dlg,.palette')) return this.activeInner.innerView
    if (this.activeInner && this.activeInner.innerView && !this.view.hasFocus()) return this.activeInner.innerView
    return this.view
  },
  toast: () => {},
  // 2.11: יומן תקלות (מוצג ב"דוח תקלות")
  errors: [],
  logError(e, where = '') {
    try { console.error(e) } catch { }
    this.errors.push({ t: new Date().toISOString(), where, msg: String(e?.message || e), stack: String(e?.stack || '').split('\n').slice(0, 6).join('\n') })
    if (this.errors.length > 60) this.errors.shift()
  },
}
