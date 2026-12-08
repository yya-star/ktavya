// טעינה בפתיחת התוכנה: שחזור הלשוניות מהטיוטות, מיקוד בחיבור האחרון (או חיבור חדש לפי העדפה), ושמירה אוטומטית לקובץ
import { loadSystemFonts } from '../doc/fonts.js'
import { app } from '../ctx.js'
import { restorePlace } from '../editor/place.js'
import { store, parseFile } from '../io/storage.js'
import { versionsDialog } from '../ui/dialogs.js'
import { toast } from '../ui/dom.js'
import * as F from '../io/fileops.js'

const AUTOSAVE_CHECK_MS = 30000
const FRESH_TEXTS = ['', 'חיבור חדש']

export class Startup {
  constructor(prevRun) { this.prevRun = prevRun; this.restored = 0; this.fresh = null }

  async run() {
    await this.restoreTabs()
    if (!app.tabs.length) await this.newTab()
    // 2.13: פתיחה בלי חיבורים קודמים = מצב התחלה ברור: חיבור חדש וריק בחלון הכתיבה, והסמן בפסקה הריקה
    if (!this.restored && (app.prefs.view === 'pages' || app.prefs.view === 'notes')) { app.prefs.view = 'write'; app.savePrefs(); try { app.ui.setView?.('write') } catch (e) { app.logError?.(e, 'startup.view') } }
    // 2.4: בפתיחה ממשיכים בחיבור האחרון (הלשונית שהייתה פעילה). חיבור חדש וריק בפתיחה הוא העדפה (prefs.startNew === true);
    // אז מוצגת הודעה עם כפתור חזרה לחיבור האחרון, כדי שלא ייראה כאילו הטיוטה נעלמה. חיבור ריק קיים משמש שוב.
    const last = app.tabs.find(t => t.docId === app.prefs.activeTab) || app.tabs.at(-1)
    if (app.prefs.startNew === true && this.restored) this.fresh = this.findFreshTab() || await this.newTab()
    const active = this.fresh || last || app.tabs[0]
    F.switchTab(active)
    if (this.fresh && last && last !== this.fresh && !this.prevRun) toast('החיבורים הקודמים פתוחים בלשוניות.', [{ label: 'חזרה ל"' + (last.meta.title || 'החיבור האחרון') + '"', run: () => F.switchTab(last) }], 7000)
    app.prefs.openTabs = app.tabs.map(t => t.docId); app.savePrefs()
    this.checkStorageKept()
    if (this.prevRun && this.restored) toast('התוכנה לא נסגרה כראוי בפעם הקודמת – שוחזרו ' + this.restored + ' חיבורים מהטיוטה האוטומטית.', [{ label: 'גרסאות', run: () => versionsDialog() }], 9000)
    try { await store.allDrafts(); store.available = true } catch (e) { store.available = false }
    app.emit('saved')
    this.showInitialView()
    this.startAutosave()
    if (!this.restored || this.fresh) this.caretToEnd()
    else if (active?.hasPlace) app.view.dispatch(app.view.state.tr.scrollIntoView())
    app.ready = true
    loadSystemFonts()
    this.ensureFocus()
    this.openFromLauncher()
  }

  // 2.13: המפעיל מעביר ‎run=<מספר ההפעלה>. אם זו לא ההפעלה הראשונה אבל אין שום נתון שמור – הדפדפן מוחק את נתוני התוכנה
  // (למשל "נקה נתוני גלישה בעת סגירה" ב־Edge), ולכן החיבורים הפתוחים לא חוזרים. מציגים הסבר במקום שקט מבלבל.
  checkStorageKept() {
    const run = +new URLSearchParams(location.search).get('run') || 0
    let seen = 0
    try { seen = +localStorage.getItem('ktav-studio-run') || 0; localStorage.setItem('ktav-studio-run', String(run)) } catch { }
    app.storageWiped = run > 1 && !seen && !this.restored
    if (app.storageWiped) toast('החיבורים שהיו פתוחים לא נשמרו: נראה שהדפדפן מוחק את נתוני כתביא בכל סגירה. ב־Edge: הגדרות › פרטיות › "בחר מה לנקות בכל פעם שאתה סוגר את הדפדפן" – כבה את "קובצי Cookie ונתוני אתר אחרים". הקבצים ששמרת (Ctrl+S) לא נפגעו.', [], 20000)
  }

  // ‎?open=<n>: המפעיל של Windows כתב את הקובץ שנפתח בלחיצה כפולה ל־open/<n>.js (ראו windows-exe-go/main.go)
  openFromLauncher() {
    const q = new URLSearchParams(location.search), id = q.get('open'), fromWord = q.get('word') === '1'
    if (id) history.replaceState(null, '', location.pathname)
    if (id) this.loadOpen(id, fromWord)
    if (q.has('run') || q.has('open')) this.watchInbox()
  }
  loadOpen(id, fromWord) {
    if (!id || !/^[0-9a-z]+$/.test(id)) return
    const s = document.createElement('script')
    s.src = 'open/' + id + '.js'
    s.onload = () => {
      const o = window.__kyOpen; window.__kyOpen = null; s.remove()
      if (!o || !o.b64) return
      const bin = atob(o.b64), bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      const file = new File([bytes], o.name || 'חיבור.ktav')
      ;(fromWord && /\.docx$/i.test(file.name) ? F.openFromWord(file) : F.openFile(file)).catch(e => toast('לא ניתן לפתוח את הקובץ: ' + (e.message || e)))
    }
    s.onerror = () => { s.remove(); toast('הקובץ שנבחר לפתיחה לא נמצא.') }
    document.head.append(s)
  }
  // 2.9: חלון אחד. כשהתוכנה כבר פתוחה, המפעיל לא פותח חלון נוסף: הוא מוסיף את הקובץ ל־open/inbox.js ומביא את החלון לקדמה,
  // והחלון הפתוח בודק את התיבה (כל שנייה וחצי, ומיד כשהוא מקבל מיקוד) ופותח כל קובץ חדש בלשונית חדשה.
  watchInbox() {
    if (location.protocol !== 'file:' || this.inboxTimer) return
    let first = true, busy = false
    const seen = new Set()
    const poll = () => {
      if (busy) return
      busy = true
      const s = document.createElement('script')
      s.src = 'open/inbox.js?t=' + Date.now()
      const done = () => { s.remove(); busy = false; first = false }
      s.onload = () => {
        const list = Array.isArray(window.__kyInbox) ? window.__kyInbox : []
        window.__kyInbox = null
        for (const it of list) {
          if (!it || seen.has(it.id)) continue
          seen.add(it.id)
          // 2.11: גם בבדיקה הראשונה – קובץ שנשלח בשניות האחרונות (בזמן שהחלון נטען)
          if (!first || (it.t && Date.now() / 1000 - it.t < 8)) { F.ackOpen(it.id); this.loadOpen(it.id, !!it.word) }
        }
        done()
      }
      s.onerror = done
      document.head.append(s)
    }
    poll()
    this.inboxTimer = setInterval(poll, 1500)
    window.addEventListener('focus', poll)
  }

  async restoreTabs() {
    for (const id of app.prefs.openTabs || []) {
      try {
        const d = await F.latestDraft(id)
        if (!d) continue
        const p = parseFile(d.json)
        app.tabs.push(restorePlace(F.makeTab(p.doc, p.meta, { docId: id, orphans: p.orphans, fileName: d.fileName, dirty: d.dirtyFile, wordPkg: p.wordPkg || null, wordFile: p.wordFile || null })))
        this.restored++
      } catch (e) { console.warn('draft restore failed', id, e); store.available = store.available && !(e && e.name === 'InvalidStateError') }
    }
  }

  async newTab() {
    const { newDocMeta } = await import('../doc/model.js')
    const t = F.makeTab(F.emptyDoc(), newDocMeta(), { atEnd: true })
    app.tabs.push(t)
    F.saveDraft(t)
    return t
  }

  findFreshTab() {
    return app.tabs.find(t => !t.fileName && !t.handle && FRESH_TEXTS.includes(t.state.doc.textContent.trim()))
  }

  showInitialView() {
    if (app.prefs.view === 'notes') app.desk.show()
    else { if (app.prefs.view !== 'write') app.pv.run(); app.view.focus() }
  }

  // בדיקה כל חצי דקה; שמירה בפועל לפי prefs.autosaveMin (רק לשוניות שיש להן קובץ)
  startAutosave() {
    setInterval(() => {
      const m = +app.prefs.autosaveMin
      if (m > 0 && Date.now() - (app._lastAuto || 0) >= m * 60000 - 500) { app._lastAuto = Date.now(); F.autoSaveAll() }
    }, AUTOSAVE_CHECK_MS)
    app._lastAuto = Date.now()
  }

  // 2.11: הסמן בחלון הכתיבה מיד בפתיחה – גם כשהחלון מקבל מיקוד רק אחרי הטעינה (Windows)
  ensureFocus() {
    const idle = () => { const a = document.activeElement; return !a || a === document.body || a === document.documentElement }
    const go = () => { if (idle() && !document.querySelector('.dlg-back,dialog[open]') && app.prefs.view !== 'notes') app.view.focus() }
    for (const ms of [50, 400, 1200]) setTimeout(go, ms)
    const once = () => { window.removeEventListener('focus', once); setTimeout(go, 30) }
    window.addEventListener('focus', once)
  }
  caretToEnd() {
    const v = app.view
    v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.atEnd(v.state.doc)))
  }
}
