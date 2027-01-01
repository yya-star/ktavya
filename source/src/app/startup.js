// טעינה בפתיחת התוכנה: שחזור הלשוניות מהטיוטות, מיקוד בחיבור האחרון (או חיבור חדש לפי העדפה), ושמירה אוטומטית לקובץ
import { loadSystemFonts } from '../doc/fonts.js'
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { runtime } from '../ctx/runtime.js'
import { events } from '../ctx/events.js'
import { restoreDraftTab } from '../io/fileops/restore.js'
import { loadSession } from '../io/fileops/lastsession.js'
import { openStartScreen, startScreenOpen, focusStartScreen } from '../ui/shell/startscreen.js'
import { store, dbReady, dbState } from '../io/storage.js'
import { waitForFile } from '../ui/shell/filewait.js'
import { versionsDialog } from '../ui/dialogs.js'
import { toast } from '../ui/dom.js'
import * as F from '../io/fileops.js'
import { disk, ls, takePending, listen } from '../io/disk.js'

const AUTOSAVE_CHECK_MS = 30000
const PENDING_ID = /^[0-9a-z]+$/
const FRESH_TEXTS = ['', 'חיבור חדש']

export class Startup {
  constructor(prevRun) {
    this.prevRun = prevRun
    this.restored = 0
    this.fresh = null
    /** @type {import('../ui/shell/filewait.js').FileWait | null} */
    this.wait = null
    this.arriving = null
  }

  async run() {
    // הקובץ שהמפעיל ביקש נקרא במקביל לשחזור, ועד שהוא מוצג אי אפשר לכתוב במה שמאחוריו
    const id = disk.on && new URLSearchParams(location.search).get('open')
    if (id && PENDING_ID.test(id)) {
      this.wait = waitForFile()
      this.arriving = takePending(id)
      this.arriving.catch(() => {}) // השגיאה מוצגת ב־loadPending
    }
    try {
      await this.start()
    } finally {
      this.wait?.release()
      this.wait = null
    }
  }

  async start() {
    // חלון שנפתח מכתובת השרת בלי סיסמה תקפה (למשל דפדפן ששחזר חלון ישן) – אין גישה לטיוטות שבדיסק
    const stale = () =>
      toast(
        'החלון הזה לא מחובר לרושם (נפתח מחוץ למפעיל או אחרי שהתוכנה נסגרה). הטיוטות שמורות בדיסק ולא נפגעו: סגרו את החלון ופתחו את רושם מהסמל.',
        [],
        60000
      )
    if (location.protocol === 'http:' && !disk.on) setTimeout(stale, 800)
    window.addEventListener('ky-disk-stale', stale)
    const warnStorage = () =>
      services.alert?.(
        'storage-write',
        'שמירת נתונים מקומיים בדיסק נכשלה. רושם ינסה שוב. השאירו את החלון פתוח עד לסיום השמירה.',
        [{ label: 'ניסיון חוזר', close: false, run: () => ls.flush() }],
        { tab: null }
      )
    window.addEventListener('ky-draft-unreadable', () =>
      services.alert?.(
        'draft-read',
        'לא ניתן לקרוא חלק מהטיוטות. הטיוטות הפגומות נשמרו בדיסק ואינן מופיעות ברשימה.',
        [],
        { tab: null }
      )
    )
    window.addEventListener('ky-storage-error', warnStorage)
    window.addEventListener('ky-storage-recovered', () => services.clearAlert?.('storage-write'))
    if (disk.writeError) warnStorage()
    // כל שלב עטוף – תקלה בשלב אחד לא משאירה חלון בלי לשוניות
    const safe = (name, f) => {
      try {
        return f()
      } catch (e) {
        console.error('startup.' + name, e)
        services.logError?.(e, 'startup.' + name)
      }
    }
    let session = null
    try {
      session = await this.sessionForScreen()
      if (!session) await this.restoreTabs()
    } catch (e) {
      console.error('startup.restore', e)
      services.logError?.(e, 'startup.restore')
    }
    if (!docState.tabs.length) await this.newTab(!!session)
    // פתיחה בלי חיבורים קודמים = מצב התחלה ברור: חיבור חדש וריק בחלון הכתיבה, והסמן בפסקה הריקה
    if (!session && !this.restored && (userPrefs.prefs.view === 'pages' || userPrefs.prefs.view === 'notes')) {
      userPrefs.prefs.view = 'write'
      userPrefs.savePrefs()
      safe('view', () => services.ui.setView?.('write'))
    }
    // בלי מסך הפתיחה ממשיכים בחיבור האחרון (הלשונית שהייתה פעילה). חיבור חדש וריק בפתיחה הוא העדפה (prefs.startNew === true);
    // אז מוצגת הודעה עם כפתור חזרה לחיבור האחרון, כדי שלא ייראה כאילו הטיוטה נעלמה. חיבור ריק קיים משמש שוב.
    const last = docState.tabs.find(t => t.docId === userPrefs.prefs.activeTab) || docState.tabs.at(-1)
    if (userPrefs.prefs.startNew === true && this.restored) this.fresh = this.findFreshTab() || (await this.newTab())
    const active = this.fresh || last || docState.tabs[0]
    try {
      F.switchTab(active)
    } catch (e) {
      // החיבור האחרון לא נטען לעורך – פותחים חיבור חדש כדי שהתוכנה תעבוד, והחיבור הבעייתי נשאר בלשונית
      console.error('startup.switch', e)
      services.logError?.(e, 'startup.switch')
      const t = await this.newTab()
      safe('switch2', () => F.switchTab(t))
      toast('החיבור האחרון לא נטען כראוי, ולכן נפתח חיבור חדש. החיבור הקודם נמצא בלשונית שלו.', [], 9000)
    }
    if (this.fresh && last && last !== this.fresh && !this.prevRun)
      toast(
        'החיבורים הקודמים פתוחים בלשוניות.',
        [{ label: 'חזרה ל"' + (last.meta.title || 'החיבור האחרון') + '"', run: () => F.switchTab(last) }],
        7000
      )
    // עד שנפתח חיבור מתוך מסך הפתיחה, הרשימה מהפעם הקודמת נשארת כמו שהיא
    if (session) safe('screen', () => this.showSession(session))
    else {
      userPrefs.prefs.openTabs = this.pendingIds
        ? [...new Set([...this.pendingIds, ...docState.tabs.map(t => t.docId)])]
        : docState.tabs.map(t => t.docId)
      userPrefs.savePrefs()
    }
    safe('storage', () => this.checkStorageKept())
    if (this.prevRun && this.restored)
      toast(
        'התוכנה לא נסגרה כראוי בפעם הקודמת – שוחזרו ' + this.restored + ' חיבורים מהטיוטה האוטומטית.',
        [{ label: 'גרסאות', run: () => versionsDialog() }],
        9000
      )
    // שינויים שלא נשמרו לקובץ מההפעלה הקודמת – אומרים זאת בגלוי (הם לא נשמרים לקובץ אוטומטית עד עריכה או Ctrl+S)
    // פס התראה קבוע (לא הודעה שנעלמת). חיבור אחד – בלשונית שלו; כמה – התראה אחת לכל התוכנה, שנסגרת כשכולם נשמרו
    if (!this.prevRun) {
      const un = docState.tabs.filter(t => t.restoredDirty)
      if (un.length === 1)
        services.alert(
          'save:' + un[0].docId,
          `ב״${un[0].meta.title}״ יש שינויים מההפעלה הקודמת שלא נשמרו לקובץ.`,
          [{ label: 'שמירה', run: () => services.file.save() }],
          { tab: un[0], kind: 'info' }
        )
      else if (un.length) {
        services.alert('restored', `ב־${un.length} חיבורים יש שינויים מההפעלה הקודמת שלא נשמרו לקובץ.`, [], {
          tab: null,
          kind: 'info'
        })
        const off = events.on('saved', () => {
          if (un.every(t => !t.dirty || !docState.tabs.includes(t))) {
            services.clearAlert('restored')
            off?.()
          }
        })
      }
    }
    if (this.pendingIds) {
      store.available = false
      toast(
        'מאגר הטיוטות של הדפדפן לא מגיב, ולכן החיבורים הקודמים עדיין לא נטענו. הם ייפתחו לבד ברגע שהמאגר יגיב. עד אז מומלץ לשמור לקובץ (Ctrl+S).',
        [],
        15000
      )
      this.restoreLater()
    } else {
      try {
        await store.draftIds()
        store.available = true
      } catch (e) {
        store.available = false
      }
    }
    safe('saved', () => events.emit('saved'))
    safe('initial', () => this.showInitialView())
    safe('autosave', () => this.startAutosave())
    // דף של מחברת שנשאר פתוח מהפעם הקודמת ממשיך להישמר לבד, גם בלי לפתוח את חלונית המחברות
    if (disk.on && userPrefs.prefs.notebook)
      setTimeout(() => import('../notebooks/autosave.js').catch(e => services.logError?.(e, 'notebooks')), 3000)
    safe('caret', () => {
      // מי שכבר פתח קובץ אחר, כשמאגר הטיוטות ענה לאט, נשאר במקום שלו בקובץ
      if (docState.tab !== active) return
      if (!this.restored || this.fresh) this.caretToEnd()
      else if (active?.hasPlace) docState.view.dispatch(docState.view.state.tr.scrollIntoView())
    })
    runtime.ready = true
    safe('fonts', () => loadSystemFonts())
    safe('focus', () => this.ensureFocus())
    safe('launcher', () => this.openFromLauncher())
    // הקריאה של כולן ארוכה כשיש טיוטות רבות, ולכן האזהרה על טיוטה פגומה באה אחרי הפתיחה ולא מעכבת אותה
    if (disk.on) setTimeout(() => this.startFolderCopies(), 4000)
    if (disk.on) setTimeout(() => store.allDrafts({ summary: true }).catch(e => console.warn('drafts check', e)), 3000)
    // מה חדש / סיור היכרות
    const offer = () =>
      setTimeout(() => import('../ui/shell/whatsnew.js').then(m => m.offerOnStartup()).catch(() => {}), 1500)
    // הסיור מצביע על הסרגלים, ולכן הוא מוצע רק אחרי שמסך הפתיחה נסגר
    if (startScreenOpen()) {
      const off = events.on('startscreen', () => {
        off()
        offer()
      })
    } else offer()
  }

  // המפעיל מעביר ‎run=<מספר ההפעלה>. אם זו לא ההפעלה הראשונה אבל אין שום נתון שמור – הדפדפן מוחק את נתוני התוכנה
  // (למשל "נקה נתוני גלישה בעת סגירה" ב־Edge), ולכן החיבורים הפתוחים לא חוזרים. מציגים הסבר במקום שקט מבלבל.
  checkStorageKept() {
    const run = +new URLSearchParams(location.search).get('run') || 0
    let seen = 0
    if (disk.on) return // הנתונים בדיסק, לא בדפדפן
    try {
      seen = +ls.getItem('ktav-studio-run') || 0
      ls.setItem('ktav-studio-run', String(run))
    } catch {}
    runtime.storageWiped = run > 1 && !seen && !this.restored
    if (runtime.storageWiped)
      toast(
        'החיבורים שהיו פתוחים לא נשמרו: נראה שהדפדפן מוחק את נתוני רושם בכל סגירה. ב־Edge: הגדרות › פרטיות › "בחר מה לנקות בכל פעם שאתה סוגר את הדפדפן" – כבה את "קובצי Cookie ונתוני אתר אחרים". הקבצים ששמרת (Ctrl+S) לא נפגעו.',
        [],
        20000
      )
  }

  // ‎?open=<n>: המפעיל של Windows כתב את הקובץ שנפתח בלחיצה כפולה ל־open/<n>.js (ראו windows-exe-go/main.go)
  openFromLauncher() {
    const q = new URLSearchParams(location.search),
      id = q.get('open'),
      fromWord = q.get('word') === '1'
    if (id || q.has('migr')) history.replaceState(null, '', location.pathname)
    // עם השרת המקומי – הקובץ מגיע מהשרת עם הנתיב שלו (שמירה ישירה לקובץ), וקבצים נוספים מגיעים בחיבור הקבוע
    if (disk.on) {
      if (id) this.loadFirst(id, fromWord)
      listen(
        (pid, word) => this.loadPending(pid, word),
        key => F.ackOpen(key)
      )
      if (disk.migrated && disk.migrated !== '0')
        toast(
          disk.migrated === 'fail'
            ? 'העברת הטיוטות מהגרסה הקודמת לא הושלמה. הטיוטות הישנות לא נמחקו; אפשר לפנות לתמיכה.'
            : 'הטיוטות וההעדפות הועברו לתיקייה קבועה במחשב (' + disk.migrated + ' פריטים). מעכשיו הן לא תלויות בדפדפן.',
          [],
          9000
        )
      return
    }
    if (id) this.loadOpen(id, fromWord)
    if (q.has('run') || q.has('open')) this.watchInbox()
  }
  // הקובץ שאיתו רושם נפתח. מה שלא נשמר בפעם הקודמת נבדק רק אחריו: הבדיקה קוראת את כל הטיוטות ומעכבת
  async loadFirst(id, fromWord) {
    const session = this.sessionLater
    const opened = await this.loadPending(id, fromWord, this.arriving)
    if (!session) return
    const rows = await loadSession()
    if (!opened) return openStartScreen(rows)
    const open = new Set(docState.tabs.map(t => t.docId))
    this.tellUnsaved(rows.filter(r => r.unsaved && !open.has(r.id)).length)
  }
  /** @returns {Promise<boolean>} האם הקובץ נפתח */
  async loadPending(id, fromWord, arriving = null) {
    if (!id || !PENDING_ID.test(id)) return false
    const wait = this.wait || waitForFile()
    this.wait = null
    try {
      const { file, handle, word } = await (arriving || takePending(id))
      if (wait.cancelled) {
        toast('הפתיחה בוטלה: ' + file.name)
        return false
      }
      wait.name(file.name)
      await ((fromWord || word) && /\.docx$/i.test(file.name) ? F.openFromWord(file, handle) : F.openFile(file, handle))
      // מה שהוקלד בזמן שהדפים הוצגו עוד ממתין בתור, ולא נכנס לקובץ שנפתח
      await new Promise(done => setTimeout(done, 60))
      return true
    } catch (e) {
      toast('לא ניתן לפתוח את הקובץ: ' + (e.message || e))
      return false
    } finally {
      wait.release()
    }
  }
  loadOpen(id, fromWord) {
    if (!id || !/^[0-9a-z]+$/.test(id)) return
    const s = document.createElement('script')
    s.src = 'open/' + id + '.js'
    s.onload = () => {
      const o = window.__kyOpen
      window.__kyOpen = null
      s.remove()
      if (!o || !o.b64) return
      const bin = atob(o.b64),
        bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      const file = new File([bytes], o.name || 'חיבור.ktav')
      ;(fromWord && /\.docx$/i.test(file.name) ? F.openFromWord(file) : F.openFile(file)).catch(e =>
        toast('לא ניתן לפתוח את הקובץ: ' + (e.message || e))
      )
    }
    s.onerror = () => {
      s.remove()
      toast('הקובץ שנבחר לפתיחה לא נמצא.')
    }
    document.head.append(s)
  }
  // חלון אחד. כשהתוכנה כבר פתוחה, המפעיל לא פותח חלון נוסף: הוא מוסיף את הקובץ ל־open/inbox.js ומביא את החלון לקדמה,
  // והחלון הפתוח בודק את התיבה (כל שנייה וחצי, ומיד כשהוא מקבל מיקוד) ופותח כל קובץ חדש בלשונית חדשה.
  watchInbox() {
    if (location.protocol !== 'file:' || this.inboxTimer) return
    let first = true,
      busy = false
    const seen = new Set()
    const poll = () => {
      if (busy) return
      busy = true
      const s = document.createElement('script')
      s.src = 'open/inbox.js?t=' + Date.now()
      const done = () => {
        s.remove()
        busy = false
        first = false
      }
      s.onload = () => {
        const list = Array.isArray(window.__kyInbox) ? window.__kyInbox : []
        window.__kyInbox = null
        for (const it of list) {
          if (!it || seen.has(it.id)) continue
          seen.add(it.id)
          // גם בבדיקה הראשונה – קובץ שנשלח בשניות האחרונות (בזמן שהחלון נטען)
          if (!first || (it.t && Date.now() / 1000 - it.t < 8)) {
            F.ackOpen(it.id)
            this.loadOpen(it.id, !!it.word)
          }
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

  // true/false – המאגר נפתח או נכשל; null – לא הגיב תוך כמה שניות
  dbAnswer() {
    this.answer ||= Promise.race([
      dbReady().then(
        () => true,
        () => false
      ),
      new Promise(r => setTimeout(() => r(null), 5000))
    ])
    return this.answer
  }
  // מסך הפתיחה לפי ההעדפה. אחרי סגירה לא תקינה, או כשהמאגר לא מגיב, משחזרים את הלשוניות כרגיל
  async sessionForScreen() {
    if (userPrefs.prefs.startScreen !== true || this.prevRun) return null
    if (this.arriving) {
      // פתיחת הקובץ מחליפה את openTabs. הרשימה נשמרת כאן, ו־loadSession מסננת אותה אחר כך (loadFirst)
      const p = userPrefs.prefs
      p.keptDrafts = [...new Set([...(p.openTabs || []), ...(p.keptDrafts || [])])]
      userPrefs.savePrefs()
      this.sessionLater = true
      return []
    }
    return (await this.dbAnswer()) ? loadSession() : null
  }
  // קובץ שנפתח בלחיצה כפולה נפתח ישר, ועל מה שלא נשמר מודיעים בלי לכסות אותו
  showSession(rows) {
    if (!new URLSearchParams(location.search).get('open')) return openStartScreen(rows)
    this.tellUnsaved(rows.filter(r => r.unsaved).length)
  }
  tellUnsaved(n) {
    if (n)
      toast(
        n === 1 ? 'חיבור אחד מהפעם הקודמת לא נשמר לקובץ.' : n + ' חיבורים מהפעם הקודמת לא נשמרו לקובץ.',
        [{ label: 'הצגה', run: () => loadSession().then(openStartScreen) }],
        12000
      )
  }

  async restoreTabs() {
    const ids = [...new Set([...(userPrefs.prefs.openTabs || []), ...(userPrefs.prefs.keptDrafts || [])])]
    if (!ids.length) return
    userPrefs.prefs.keptDrafts = []
    // אם המאגר לא נפתח תוך כמה שניות – משחזרים רק מהיומן המהיר (localStorage) וממשיכים; השאר נטען כשהמאגר יגיב
    if ((await this.dbAnswer()) === null) {
      dbState.slow = true
      const pending = []
      for (const id of ids) {
        const j = F.readJournal(id)
        if (!j || !this.addRestored(id, j)) pending.push(id)
      }
      if (pending.length) runtime.pendingTabIds = this.pendingIds = pending
      return
    }
    for (const id of ids) {
      try {
        const d = await F.latestDraft(id)
        if (d) this.addRestored(id, d)
      } catch (e) {
        console.warn('draft restore failed', id, e)
        store.available = store.available && !(e && e.name === 'InvalidStateError')
      }
    }
  }
  addRestored(id, d, push = true) {
    try {
      const t = restoreDraftTab(id, d)
      if (push) docState.tabs.push(t)
      this.restored++
      return t
    } catch (e) {
      console.warn('draft parse failed', id, e)
      services.logError?.(e, 'startup.parse')
    }
  }
  // המאגר הגיב באיחור: פותחים את החיבורים שחיכו בלשוניות (בלי לעבור אליהם)
  restoreLater() {
    dbReady().then(
      async () => {
        store.available = true
        let n = 0
        for (const id of this.pendingIds || []) {
          if (docState.tabs.some(t => t.docId === id)) continue
          try {
            const d = await F.latestDraft(id)
            if (d) {
              const t = this.addRestored(id, d, false)
              if (t) {
                docState.tabs.push(t)
                n++
              }
            }
          } catch (e) {
            console.warn('late restore', id, e)
          }
        }
        this.pendingIds = runtime.pendingTabIds = null
        userPrefs.prefs.openTabs = docState.tabs.map(t => t.docId)
        userPrefs.savePrefs()
        events.emit('tabs')
        if (n) toast('נטענו ' + n + ' חיבורים קודמים בלשוניות.', [], 6000)
      },
      e => {
        console.error('db failed', e)
        services.logError?.(e, 'startup.db')
      }
    )
  }

  // placeholder – מסמך ריק מאחורי מסך הפתיחה: לא נשמר ולא נזכר עד שכותבים בו
  async newTab(placeholder = false) {
    const { newDocMeta } = await import('../doc/model.js')
    const { applyNewDocLayout } = await import('../ui/pages/printlayout.js')
    const t = F.makeTab(F.blankDoc(), applyNewDocLayout(newDocMeta()), { atEnd: true })
    t.placeholder = placeholder
    docState.tabs.push(t)
    F.saveDraft(t)
    return t
  }

  findFreshTab() {
    return docState.tabs.find(t => !t.fileName && !t.handle && FRESH_TEXTS.includes(t.state.doc.textContent.trim()))
  }

  showInitialView() {
    if (userPrefs.prefs.view === 'notes') services.desk.show()
    else {
      if (userPrefs.prefs.view !== 'write') services.pv.run()
      docState.view.focus()
    }
  }

  async startFolderCopies() {
    await (await import('../io/foldercopy.js')).startFolderCopies()
    ;(await import('../ui/folderbackup.js')).startFolderNotices()
  }

  // בדיקה כל חצי דקה; שמירה בפועל לפי prefs.autosaveMin (רק לשוניות שיש להן קובץ)
  startAutosave() {
    setInterval(() => {
      const m = +userPrefs.prefs.autosaveMin
      if (m > 0 && Date.now() - (runtime._lastAuto || 0) >= m * 60000 - 500) {
        runtime._lastAuto = Date.now()
        F.autoSaveAll()
      }
    }, AUTOSAVE_CHECK_MS)
    runtime._lastAuto = Date.now()
  }

  // הסמן בחלון הכתיבה מיד בפתיחה – גם כשהחלון מקבל מיקוד רק אחרי הטעינה (Windows)
  ensureFocus() {
    const idle = () => {
      const a = document.activeElement
      return !a || a === document.body || a === document.documentElement
    }
    const go = () => {
      if (startScreenOpen()) return focusStartScreen()
      if (idle() && !document.querySelector('.dlg-back,dialog[open]') && userPrefs.prefs.view !== 'notes')
        docState.view.focus()
    }
    for (const ms of [50, 400, 1200]) setTimeout(go, ms)
    const once = () => {
      window.removeEventListener('focus', once)
      setTimeout(go, 30)
    }
    window.addEventListener('focus', once)
  }
  caretToEnd() {
    const v = docState.view
    v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.atEnd(v.state.doc)))
  }
}
