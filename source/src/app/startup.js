// טעינה בפתיחת התוכנה: שחזור הלשוניות מהטיוטות, מיקוד בחיבור האחרון (או חיבור חדש לפי העדפה), ושמירה אוטומטית לקובץ
import { app } from '../ctx.js'
import { restorePlace } from '../editor/place.js'
import { store, parseFile } from '../storage.js'
import { versionsDialog } from '../ui/dialogs.js'
import { toast } from '../ui/dom.js'
import * as F from '../fileops.js'

const AUTOSAVE_CHECK_MS = 30000
const FRESH_TEXTS = ['', 'חיבור חדש']

export class Startup {
  constructor(prevRun) { this.prevRun = prevRun; this.restored = 0; this.fresh = null }

  async run() {
    await this.restoreTabs()
    if (!app.tabs.length) await this.newTab()
    // 2.4: בפתיחה ממשיכים בחיבור האחרון (הלשונית שהייתה פעילה). חיבור חדש וריק בפתיחה הוא העדפה (prefs.startNew === true);
    // אז מוצגת הודעה עם כפתור חזרה לחיבור האחרון, כדי שלא ייראה כאילו הטיוטה נעלמה. חיבור ריק קיים משמש שוב.
    const last = app.tabs.find(t => t.docId === app.prefs.activeTab) || app.tabs.at(-1)
    if (app.prefs.startNew === true && this.restored) this.fresh = this.findFreshTab() || await this.newTab()
    const active = this.fresh || last || app.tabs[0]
    F.switchTab(active)
    if (this.fresh && last && last !== this.fresh && !this.prevRun) toast('החיבורים הקודמים פתוחים בלשוניות.', [{ label: 'חזרה ל"' + (last.meta.title || 'החיבור האחרון') + '"', run: () => F.switchTab(last) }], 7000)
    app.prefs.openTabs = app.tabs.map(t => t.docId); app.savePrefs()
    if (this.prevRun && this.restored) toast('התוכנה לא נסגרה כראוי בפעם הקודמת – שוחזרו ' + this.restored + ' חיבורים מהטיוטה האוטומטית.', [{ label: 'גרסאות', run: () => versionsDialog() }], 9000)
    try { await store.allDrafts(); store.available = true } catch (e) { store.available = false }
    app.emit('saved')
    this.showInitialView()
    this.startAutosave()
    if (!this.restored || this.fresh) this.caretToEnd()
    else if (active?.hasPlace) app.view.dispatch(app.view.state.tr.scrollIntoView())
    app.ready = true
    this.openFromLauncher()
  }

  // ‎?open=<n>: המפעיל של Windows כתב את הקובץ שנפתח בלחיצה כפולה ל־open/<n>.js (ראו windows-exe-go/main.go)
  openFromLauncher() {
    const id = new URLSearchParams(location.search).get('open')
    if (!id || !/^[0-9a-z]+$/.test(id)) return
    history.replaceState(null, '', location.pathname)
    const s = document.createElement('script')
    s.src = 'open/' + id + '.js'
    s.onload = () => {
      const o = window.__kyOpen; window.__kyOpen = null; s.remove()
      if (!o || !o.b64) return
      const bin = atob(o.b64), bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      F.openFile(new File([bytes], o.name || 'חיבור.ktav')).catch(e => toast('לא ניתן לפתוח את הקובץ: ' + (e.message || e)))
    }
    s.onerror = () => { s.remove(); toast('הקובץ שנבחר לפתיחה לא נמצא.') }
    document.head.append(s)
  }

  async restoreTabs() {
    for (const id of app.prefs.openTabs || []) {
      try {
        const d = await F.latestDraft(id)
        if (!d) continue
        const p = parseFile(d.json)
        app.tabs.push(restorePlace(F.makeTab(p.doc, p.meta, { docId: id, orphans: p.orphans, fileName: d.fileName, dirty: d.dirtyFile })))
        this.restored++
      } catch (e) { console.warn('draft restore failed', id, e); store.available = store.available && !(e && e.name === 'InvalidStateError') }
    }
  }

  async newTab() {
    const { newDocMeta } = await import('../model.js')
    const t = F.makeTab(F.emptyDoc(), newDocMeta())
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

  caretToEnd() {
    const v = app.view
    v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.atEnd(v.state.doc)))
  }
}
