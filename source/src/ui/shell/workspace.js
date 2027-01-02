// סביבת העבודה: החלוניות (מבנה, כתיבה, שולחן ביאורים, עמודים), המחיצה ביניהן, התצוגות והזום
import { docState } from '../../ctx/doc.js'
import { userPrefs, acceptPref } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { saveDocView } from './docview.js'
import { chooseWriteLayout, layoutForKind, layoutKind } from './docview-state.js'
import { el } from '../../util.js'
import { closeNote } from '../../editor/notes.js'
import { printLayoutOn, plPrintPages } from '../pages/printlayout.js'
import { SideBars } from './sidebars.js'
import { PluginDock } from './plugindock.js'
import { confirmHugePages, hasColumns, isHugeDoc } from '../../io/fileops/tabs.js'
import { wordPagesOn } from '../wordpages/index.js'
import { clampZoom } from '../view/zoomscale.js'
import { fitBook, fitWriting, followsWindow, writingFit } from '../view/zoomfit.js'

/** העימוד של מסמך Word פתוח (ui/pages/wordlayout.js) מוצג עכשיו ליד העורך */
const wordLayoutOpen = () => !!document.querySelector('.wl-pane')

export class Workspace {
  constructor() {
    this.outlinePane = el('div', { class: 'outline' })
    this.paper = el('div', { class: 'paper' })
    this.editorPane = el('div', { class: 'editor-pane' }, this.paper)
    this.deskPane = el('div', { class: 'desk-pane hidden' })
    this.pagesPane = el('div', { class: 'pages-pane' })
    // חלונית התוספים בצד שמאל – תופסת את מקום חלונית העימוד, ואפשר לחזור לעימוד בלשונית
    this.dockTabs = el('div', { class: 'ol-tabs', role: 'group', 'aria-label': 'החלונית השמאלית' })
    this.dockBody = el('div', { class: 'dock-body' })
    this.pluginDock = el('div', { class: 'plugin-dock hidden' }, this.dockTabs, this.dockBody)
    // לשונית שליפה בקצה חלונית הצד: לחיצה מחביאה או שולפת את החלונית
    this.sideHandle = el(
      'button',
      { class: 'side-handle', title: 'הצגה/הסתרה של חלונית הצד (Ctrl+\\)', onclick: () => this.toggleOutline() },
      el('span', {}, 'מבנה · ביאורים')
    )
    this.divider = el('div', {
      class: 'pane-resizer',
      role: 'separator',
      'aria-orientation': 'vertical',
      'aria-valuemin': '24',
      'aria-valuemax': '76',
      'aria-valuenow': String(Math.round((userPrefs.prefs.writeFrac || 0.5) * 100)),
      tabindex: '0',
      title: 'רוחב חלון הכתיבה',
      'aria-label': 'רוחב חלון הכתיבה'
    })
    // ידית לשינוי רוחב חלונית הצד (גרירה, חצים, לחיצה כפולה = רוחב רגיל); הרוחב נשמר ב־prefs.sideWidth
    this.sideResizer = el('div', {
      class: 'side-resizer',
      role: 'separator',
      tabindex: '0',
      'aria-orientation': 'vertical',
      title: 'גרירה: הקטנה או הגדלה של חלונית הצד (לחיצה כפולה: רוחב רגיל)',
      'aria-label': 'רוחב חלונית הצד'
    })
    // לשונית שליפה גם לחלונית העמודים (השמאלית): לחיצה מציגה או מסתירה את העימוד לצד הכתיבה
    this.pagesHandle = el(
      'button',
      {
        class: 'side-handle pages-handle',
        title: 'הצגה/הסתרה של חלונית העימוד (F6)',
        onclick: () => this.togglePages()
      },
      el('span', {}, 'עימוד · עמודים')
    )
    this.el = el(
      'div',
      { class: 'main' },
      this.outlinePane,
      this.sideResizer,
      this.sideHandle,
      this.editorPane,
      this.deskPane,
      this.divider,
      this.pagesPane,
      this.pluginDock,
      this.pagesHandle
    )
    this.el.style.setProperty('--write-frac', userPrefs.prefs.writeFrac || Workspace.WRITE_FRAC)
    this.installDivider()
    this.installSideResizer()
    events.on('word-layout', () => this.status && this.applyLayout())
    this.pinch = 0
    this.pinchFrame = 0
    /** @type {number | null} הזום שמילא את החלון בחיבור עם טורים (filledZoom) */
    this.heldFit = null
  }

  // רכיבים שנוצרים אחרי החלוניות
  /** @param {{
   * status: import('./statusbar.js').StatusBar,
   * pv: ReturnType<typeof import('../pages/pageview.js').createPageView>,
   * outline: ReturnType<typeof import('./outline.js').createOutline>,
   * desk: import('../notes/notesdesk.js').NotesDesk
   * }} components */
  attach({ status, pv, outline, desk }) {
    this.status = status
    this.pv = pv
    this.outline = outline
    this.desk = desk
    if (this.attached) return
    this.attached = true
    this.writeObserver = new ResizeObserver(() => this.queueWritingFit())
    this.writeObserver.observe(this.editorPane)
    this.writeObserver.observe(this.paper)
    this.dock = new PluginDock(this, outline.pluginBody)
    this.sideBars = new SideBars(this, outline)
    events.on('tab', () => {
      this.heldFit = null
      const closed = this.pagesPane.classList.contains('hidden')
      this.applyLayout()
      // ממסמך Word, שבו חלונית העימוד סגורה, לחיבור: היא נפתחת רק עכשיו, והעימוד שהחלפת הלשונית ביקשה לא נעשה
      if (closed && !this.pagesPane.classList.contains('hidden')) this.pv.run()
    })
    events.on('meta', () => this.queueWritingFit())
    // מעבר בין פריסת הדפסה לעימוד תורני (מההגדרות או מהפקודה) משנה את החלונות
    let pl = null,
      kind = null
    events.on('meta', () => {
      const now = printLayoutOn(),
        nowKind = layoutKind()
      if (kind !== null && nowKind !== kind) this.followKind()
      if (pl !== null && now !== pl) this.applyLayout()
      pl = now
      kind = nowKind
    })
    events.on('tab', () => {
      pl = printLayoutOn()
      kind = layoutKind()
    })
  }

  // ---------- מחיצה בין הכתיבה לעמודים ----------
  static WRITE_FRAC = 0.64 // החלק של הכתיבה עד שגוררים את המחיצה
  splitSize(value) {
    const v = Math.max(0.24, Math.min(0.85, value))
    this.el.style.setProperty('--write-frac', v)
    this.divider.setAttribute('aria-valuenow', String(Math.round(v * 100)))
    this.pendingFrac = v
  }

  commitDivider() {
    clearTimeout(this.fitT)
    if (this.pendingFrac == null) return
    const value = this.pendingFrac
    this.pendingFrac = null
    if (userPrefs.prefs.writeFrac !== value) {
      userPrefs.prefs.writeFrac = value
      userPrefs.savePrefs()
    }
    this.fitBoth()
  }

  installDivider() {
    const d = this.divider
    d.onpointerdown = e => {
      if (e.button !== 0 || !e.isPrimary) return
      clearTimeout(this.fitT)
      d.setPointerCapture(e.pointerId)
      e.preventDefault()
    }
    d.onpointermove = e => {
      if (!d.hasPointerCapture(e.pointerId)) return
      const r = this.editorPane.getBoundingClientRect()
      const width = this.editorPane.clientWidth + this.pagesPane.clientWidth
      if (width <= 0) return
      // גרירה של חלונית שהוקטנה לפי העמודים: מעכשיו העמודים עוקבים אחריה
      if (this.pv?.hugged()) this.pv.fitWidth()
      this.fillWriting()
      this.splitSize((r.right - e.clientX) / width)
    }
    d.onkeydown = e => {
      if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return
      this.fillWriting()
      this.splitSize(
        (this.pendingFrac ?? userPrefs.prefs.writeFrac ?? Workspace.WRITE_FRAC) + (e.key === 'ArrowLeft' ? 0.03 : -0.03)
      )
      e.preventDefault()
      clearTimeout(this.fitT)
      this.fitT = setTimeout(() => this.commitDivider(), 300)
    }
    d.onpointerup = d.onpointercancel = d.onlostpointercapture = () => this.commitDivider()
    d.onblur = () => this.commitDivider()
    window.addEventListener('pagehide', () => this.commitDivider())
  }

  // הזזת המחיצה: מעכשיו דף הכתיבה ממלא את רוחב החלון שלו, גם כשהחלון גדל, עד שמשנים את הזום ביד.
  // מי שבחר התאמה אחרת (רוחב הטקסט, עמוד שלם) נשאר איתה
  fillWriting() {
    const p = userPrefs.prefs
    this.heldFit = null
    if (p.zoomFit) return
    p.fitWriting = p.fillWriting = true
  }

  // בטורים סופי העמודים תלויים בזום, ולכן שם ההתאמה מחושבת רק כשמזיזים את המחיצה ולא בכל שינוי של החלון
  filledZoom() {
    if (followsWindow()) return writingFit(this, 'width')
    if (this.pendingFrac == null) this.heldFit ??= writingFit(this, 'width')
    return this.heldFit
  }

  // רוחב הכתיבה בפועל נגזר מרוחב הגיליון הלא מוגדל. ההתאמה זמנית והזום הידני נפרד לכל מצב תצוגה.
  // לא בטורים: שם שבירת השורות תלויה בהגדלה, ורוחב החלון היה מזיז את סופי העמודים
  queueWritingFit() {
    if (this.fitFrame) return
    this.fitFrame = requestAnimationFrame(() => {
      this.fitFrame = 0
      const p = userPrefs.prefs
      let zoom = p.zoom || 1
      const width = this.editorPane.clientWidth
      if (p.zoomFit && docState.meta && docState.view && followsWindow()) zoom = writingFit(this, p.zoomFit) || zoom
      else if (p.fillWriting && this.el.classList.contains('split') && docState.meta && docState.view)
        zoom = this.filledZoom() || zoom
      else if (
        (this.el.classList.contains('split')
          ? p.fitWriting !== false
          : p.view === 'write' && p.fitSinglePage !== false && zoom === 1) &&
        p.writeLayout === 'pages' &&
        width > 60 &&
        this.paper.offsetWidth > 50 &&
        docState.meta &&
        docState.view &&
        !hasColumns(docState.view.state.doc, docState.meta)
      ) {
        zoom = Math.min(zoom, Math.max(0.2, Math.floor((100 * (width - 32)) / this.paper.offsetWidth) / 100))
      }
      if (Number(this.paper.style.zoom) !== zoom) this.paper.style.zoom = zoom
      if (!['pages', 'onpage'].includes(this.status.view)) this.status.syncWritingZoom(zoom)
      services.pageWrite?.rescaled()
    })
  }

  fitBoth() {
    if (userPrefs.prefs.pageFit && this.pagesPane.offsetWidth > 60) this.pv?.fitWidth()
    this.queueWritingFit()
  }

  // ---------- רוחב חלונית הצד ----------
  static SIDE_DEFAULT = 220
  static SIDE_MIN = 170
  sideWidth(px, save = true) {
    const max = Math.max(Workspace.SIDE_MIN, Math.min(640, Math.round(window.innerWidth * 0.5)))
    const w = px == null ? null : Math.round(Math.max(Workspace.SIDE_MIN, Math.min(max, px)))
    if (w == null) this.el.style.removeProperty('--side-w')
    else this.el.style.setProperty('--side-w', w + 'px')
    this.sideResizer.setAttribute('aria-valuenow', String(w || Workspace.SIDE_DEFAULT))
    if (save) {
      userPrefs.prefs.sideWidth = w
      userPrefs.savePrefs()
    }
    return w
  }
  installSideResizer() {
    const d = this.sideResizer,
      pane = this.outlinePane
    if (userPrefs.prefs.sideWidth) this.sideWidth(userPrefs.prefs.sideWidth, false)
    let start = null
    d.onpointerdown = e => {
      d.setPointerCapture(e.pointerId)
      e.preventDefault()
      start = {
        x: e.clientX,
        w: pane.getBoundingClientRect().width,
        rtl: getComputedStyle(this.el).direction === 'rtl'
      }
      document.body.classList.add('side-resizing')
    }
    d.onpointermove = e => {
      if (!start || !d.hasPointerCapture(e.pointerId)) return
      const dx = e.clientX - start.x
      this.sideWidth(start.w + (start.rtl ? -dx : dx), false)
    }
    const end = e => {
      if (!start) return
      start = null
      document.body.classList.remove('side-resizing')
      userPrefs.prefs.sideWidth = parseInt(this.el.style.getPropertyValue('--side-w')) || null
      userPrefs.savePrefs()
    }
    d.onpointerup = end
    d.onpointercancel = end
    d.ondblclick = () => this.sideWidth(null)
    d.onkeydown = e => {
      if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return
      const rtl = getComputedStyle(this.el).direction === 'rtl',
        grow = (e.key === 'ArrowLeft') === rtl
      this.sideWidth(pane.getBoundingClientRect().width + (grow ? 20 : -20))
      e.preventDefault()
    }
  }

  // ---------- תצוגות ----------
  // כתיבה על הדף (עריכה בעימוד עצמו)
  setOnPage(on) {
    userPrefs.prefs.onPage = !!on
    userPrefs.savePrefs()
    if (on && userPrefs.prefs.view !== 'pages') {
      this.setView('pages')
      if (userPrefs.prefs.view !== 'pages') {
        userPrefs.prefs.onPage = false
        userPrefs.savePrefs()
      }
    } else this.applyLayout()
    if (on && userPrefs.prefs.onPage) {
      try {
        if (this.pv.state.zoom < 0.95) this.pv.fitWidth()
      } catch {}
      docState.view.focus({ preventScroll: true })
      this.pv.onPage?.draw()
      if (!userPrefs.prefs.onPageHint) {
        userPrefs.prefs.onPageHint = true
        userPrefs.savePrefs()
        services.toast(
          'כתיבה על הדף: לוחצים על הטקסט בעמוד וכותבים, גם בתוך הביאורים. לחיצה על ציון עוברת לביאור שלו. העימוד מתעדכן תוך כדי כתיבה.',
          [],
          9000
        )
      }
    }
  }

  setView(v) {
    // בפריסת הדפסה דפי הכתיבה הם העימוד. חלונית העימוד נפתחת גם בפריסת הדפסה (ובה הבחירה בין פריסת ההדפסה לתבנית);
    // "רושם" – רק כשהעימוד לפי תבנית
    if (v === 'onpage' && plPrintPages()) return this.printLayoutView(v)
    if (v === 'onpage') return this.setOnPage(true)
    if (v !== 'pages' && userPrefs.prefs.onPage && v !== userPrefs.prefs.view) {
      userPrefs.prefs.onPage = false
    }
    if (docState.meta?.leaflet && v !== 'write') {
      services.toast('בעלון העמודים מעוצבים בחופשיות, בלי עימוד תורני אוטומטי.')
      return
    }
    // כשהעימוד של מסמכי Word דולק, "זה לצד זה" הוא העימוד שליד העורך
    if (docState.meta?.word && userPrefs.prefs.wordLayout && ['write', 'split'].includes(v)) {
      if (wordLayoutOpen() !== (v === 'split')) import('../pages/wordlayout.js').then(m => m.toggle())
      if (v === 'split') return
    }
    if (docState.meta?.word && v !== 'write') {
      services.toast(
        'במסמך Word אין עימוד תורני. להפעלתו אפשר להמיר את המסמך לחיבור רושם.',
        [{ label: 'המרה לחיבור רושם', run: () => services.file.convertWord() }],
        7000
      )
      return
    }
    const was = userPrefs.prefs.view
    const temporary = acceptPref(userPrefs.prefs, 'view')
    if (v === was) {
      if (temporary) userPrefs.savePrefs()
      return this.applyLayout()
    }
    if (v === 'notes' && docState.activeInner && !docState.activeInner.isDesk) closeNote(docState.activeInner)
    if (v === 'notes') userPrefs.prefs.prevView = was
    this.commitDivider()
    userPrefs.prefs.view = v
    userPrefs.savePrefs()
    this.applyLayout()
    if (v === 'notes') this.desk.show()
    else if (this.desk.active) this.desk.hide()
    if (v === 'split' || v === 'pages') this.pv.run()
  }

  printLayoutView(v) {
    if (userPrefs.prefs.view !== 'notes' && userPrefs.prefs.view !== 'write') {
      userPrefs.prefs.view = 'write'
      userPrefs.savePrefs()
    }
    if (userPrefs.prefs.view === 'notes') return this.setView('write')
    if (userPrefs.prefs.writeLayout !== 'pages') return this.setWriteLayout('pages', { ask: true })
    this.applyLayout()
    services.toast(
      'העימוד של החיבור הוא פריסת Word. לכתיבה בתצוגת "רושם" בוחרים תבנית עימוד ברשימה של חלונית העימוד.',
      [],
      6000
    )
  }

  applyLayout() {
    const { zoom } = userPrefs.prefs,
      outline = userPrefs.prefs.outline && !docState.tab?.quietSide
    // מסמך Word נערך תמיד בחלון הכתיבה בתצוגת דפים (בלי העימוד התורני)
    const word = !!docState.meta?.word,
      leaf = !!docState.meta?.leaflet
    // חיבור בפריסת הדפסה – דפי הכתיבה הם העמודים. חלונית העימוד בכל זאת נפתחת (בחירת עימוד אחר)
    const v = word || leaf ? 'write' : userPrefs.prefs.view
    // בעלון חלון העלון מחליף את חלון הכתיבה ואת חלונית העמודים
    this.editorPane.classList.toggle('hidden', leaf || v === 'pages' || v === 'notes')
    const dockId = !word && !leaf && v === 'split' ? this.dock?.currentId() || null : null
    this.pagesPane.classList.toggle('hidden', leaf || v === 'write' || v === 'notes' || !!dockId)
    this.deskPane.classList.toggle('hidden', v !== 'notes')
    this.el.classList.toggle('split', v === 'split')
    this.outlinePane.classList.toggle('hidden', !outline)
    this.outlinePane.inert = !outline
    this.sideResizer.classList.toggle('hidden', !outline)
    this.sideHandle.classList.toggle('closed', !outline)
    this.sideHandle.setAttribute('aria-expanded', String(!!outline))
    const pagesOpen = v === 'split' || v === 'pages'
    this.pagesHandle.classList.toggle('hidden', v === 'notes' || word || leaf)
    this.divider.classList.toggle('hidden', leaf)
    this.pagesHandle.classList.toggle('closed', !pagesOpen)
    this.pagesHandle.setAttribute('aria-expanded', String(pagesOpen))
    this.dock?.sync(dockId)
    // כתיבה על הדף = תצוגת עמודים + העורך מוסתר מחוץ למסך (מקבל את ההקלדה)
    const onpage = v === 'pages' && !!userPrefs.prefs.onPage && !word && !leaf
    const switched = onpage !== document.body.classList.contains('onpage')
    document.body.classList.toggle('onpage', onpage)
    // ההתאמה לרוחב מוגבלת רק כשכותבים על הדף, ולכן מחושבת שוב בכניסה וביציאה
    if (switched && userPrefs.prefs.pageFit) this.pv?.fitWidth()
    this.status.sync({
      view: onpage ? 'onpage' : word && wordLayoutOpen() ? 'split' : v,
      zoom: v === 'pages' ? this.pv.state.zoom : zoom,
      outline,
      writeLayout: word ? (wordPagesOn() ? 'word' : 'pages') : userPrefs.prefs.writeLayout
    })
    if (v !== 'split' || !userPrefs.prefs.fitWriting) this.paper.style.zoom = zoom
    this.queueWritingFit()
    if (outline) this.outline.render()
    this.sideBars?.sync()
    services.pageWrite?.sync()
    services.wordPages?.sync()
    services.leaflet?.sync()
    events.emit('view-changed')
  }

  /** מה מוצג בצד שמאל: 'pages' (העימוד) או 'plugin:<מזהה>' (חלונית של תוסף במקום העימוד) */
  setLeftTab(t) {
    userPrefs.prefs.leftTab = t
    userPrefs.savePrefs()
    if (t !== 'pages' && userPrefs.prefs.view !== 'split') this.setView('split')
    else this.applyLayout()
    if (t === 'pages') {
      this.pv?.run()
      this.fitBoth()
    }
  }

  // חלונית העימוד נפתחת ונסגרת בלחיצה, כמו חלונית הצד
  togglePages() {
    if (docState.meta?.word || docState.meta?.leaflet) return
    const v = userPrefs.prefs.view
    if (v === 'split') this.setView('write')
    else if (v === 'pages') this.setView('split')
    else this.setView('split')
  }

  // החיבור עבר לעימוד מסוג אחר – גם צורת הכתיבה שלו, אלא אם המשתמש כבר בחר אותה לחיבור הזה
  followKind() {
    const mode = layoutForKind()
    if (!mode || mode === userPrefs.prefs.writeLayout) return
    if (mode === 'pages' && isHugeDoc(docState.tab, docState.view.state.doc)) return
    if (docState.activeInner && !docState.activeInner.isDesk) closeNote(docState.activeInner)
    userPrefs.prefs.writeLayout = mode
    userPrefs.savePrefs()
    this.applyLayout()
  }

  // תצוגת דפים / תצוגה רציפה בחלון הכתיבה
  // ask – בחירה של המשתמש (כפתור, פקודה): בחיבור גדול אזהרה לפני תצוגת הדפים. מעבר מתוך ההדפסה – בלי שאלה
  setWriteLayout(mode, { ask = false } = {}) {
    if (docState.meta?.word) {
      services.toast('מסמך Word מוצג תמיד בתצוגת דפים, כמו ב־Word')
      return
    }
    if (mode !== 'pages' && mode !== 'flow') mode = userPrefs.prefs.writeLayout === 'pages' ? 'flow' : 'pages'
    if (
      ask &&
      mode === 'pages' &&
      userPrefs.prefs.writeLayout !== 'pages' &&
      isHugeDoc(docState.tab, docState.view.state.doc)
    ) {
      const tab = docState.tab
      confirmHugePages(tab).then(ok => ok && docState.tab === tab && this.choosePages())
      return
    }
    if (userPrefs.prefs.view === 'pages' || userPrefs.prefs.view === 'notes') userPrefs.prefs.view = 'write'
    if (docState.activeInner && !docState.activeInner.isDesk) closeNote(docState.activeInner)
    if (ask) chooseWriteLayout(mode)
    else userPrefs.prefs.writeLayout = mode
    userPrefs.savePrefs()
    saveDocView() // גם לחיבור הזה
    this.applyLayout()
    services.toast(mode === 'pages' ? 'תצוגת דפים: כל הביאורים בתחתית כל עמוד, ניתנים לעריכה' : 'תצוגה רציפה')
  }

  // אחרי האזהרה על חיבור גדול
  choosePages() {
    chooseWriteLayout('pages')
    this.setWriteLayout('pages')
  }

  toggleOutline() {
    acceptPref(userPrefs.prefs, 'outline')
    if (docState.tab?.quietSide) {
      delete docState.tab.quietSide
      userPrefs.prefs.outline = true
    } else userPrefs.prefs.outline = !userPrefs.prefs.outline
    userPrefs.savePrefs()
    this.applyLayout()
  }

  // ---------- זום ----------
  zoom(d) {
    const pv = this.pv
    if (userPrefs.prefs.view === 'pages') {
      if (d === 0) pv.fitWidth()
      else pv.setZoom(pv.state.zoom + d * 0.1)
      return
    }
    const current = Number(this.paper.style.zoom) || userPrefs.prefs.zoom
    // הגדלה בתצוגת כתיבה לא מבטלת את ההתאמה בפיצול
    if (d === 0 || userPrefs.prefs.view === 'split') userPrefs.prefs.fitWriting = d === 0
    if (userPrefs.prefs.view === 'write') userPrefs.prefs.fitSinglePage = d === 0
    userPrefs.prefs.zoomFit = ''
    userPrefs.prefs.fillWriting = false
    this.setWritingZoom(d === 0 ? 1 : clampZoom(current + d * 0.1))
  }

  /** @param {number} z */
  setWritingZoom(z) {
    userPrefs.prefs.zoom = z
    userPrefs.savePrefs()
    this.applyLayout()
  }

  /** זום מדויק (חלון הזום, המחוון, 100%), במה שעל המסך: עימוד הספר או חלון הכתיבה @param {number} z */
  zoomTo(z) {
    const p = userPrefs.prefs
    if (docState.meta?.leaflet) return services.leaflet.setZoom(z)
    if (p.view === 'pages') return this.pv.setZoom(z)
    p.zoomFit = ''
    p.fillWriting = false
    p.fitWriting = p.fitSinglePage = false
    this.setWritingZoom(clampZoom(z))
  }

  /** @param {'width' | 'text' | 'page'} mode */
  zoomFit(mode) {
    if (docState.meta?.leaflet) return services.leaflet.fitWidth()
    if (userPrefs.prefs.view === 'pages') return fitBook(this, mode)
    fitWriting(this, mode)
  }

  // צביטה בשתי אצבעות על משטח המגע (וגם Ctrl+גלגלת) מגדילה רק את המסמך שמתחת לסמן, לא את כל התוכנה.
  // הדפדפן מדווח על צביטה כ־wheel עם ctrlKey; ביטול ברירת המחדל מונע את הזום של הדפדפן.
  onWheel(e) {
    if (!e.ctrlKey) return
    e.preventDefault()
    const inPages = !!e.target.closest?.('.pages-pane')
    this.pinch += e.deltaY
    if (this.pinchFrame) return
    this.pinchFrame = requestAnimationFrame(() => {
      this.pinchFrame = 0
      const factor = Math.exp(-this.pinch / 300)
      this.pinch = 0
      if (inPages || userPrefs.prefs.view === 'pages') this.pv.setZoom(this.pv.state.zoom * factor)
      else {
        const current = Number(this.paper.style.zoom) || userPrefs.prefs.zoom
        if (userPrefs.prefs.view === 'split') userPrefs.prefs.fitWriting = false
        if (userPrefs.prefs.view === 'write') userPrefs.prefs.fitSinglePage = false
        userPrefs.prefs.zoomFit = ''
        userPrefs.prefs.fillWriting = false
        this.setWritingZoom(clampZoom(current * factor))
      }
    })
  }

  installZoomGestures() {
    window.addEventListener('wheel', e => this.onWheel(e), { passive: false })
    // Ctrl+0 / Ctrl+= / Ctrl+- של הדפדפן עצמו לא יגדילו את הממשק: הפקודות של רושם מטפלות בהם
    window.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && ['=', '+', '-', '0'].includes(e.key) && !e.defaultPrevented) {
        e.preventDefault()
        this.zoom(e.key === '0' ? 0 : e.key === '-' ? -1 : 1)
      }
    })
  }
}
