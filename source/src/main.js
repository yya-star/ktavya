// ״רושם״ – נקודת הכניסה. מרכיבה את הממשק מתוך המחלקות שבתיקיות ui/, editor/ ו־app/.
import { acceptPref } from './ctx/prefs.js'
import { app } from './ctx.js'
import { newId, setNumberReorderSource } from './util.js'
import { schema } from './doc/schema.js'
import { loadPrefs, savePrefs, markRunning, useDiskStore, prefsFixed } from './io/storage.js'
import { initDisk, disk } from './io/disk.js'
import { basicChosen } from './doc/lastlines.js'
import { OLD_NAMES, shapeTemplate, switchTemplate } from './doc/model.js'
import { mbStyles } from './doc/mblook.js'
import * as F from './io/fileops.js'
import { handleKey, installPageBackdrop, showGridlines } from './commands.js'
import { showCommentMarks } from './editor/comments.js'
import { installLineBox } from './editor/linebox.js'
import { installTypography } from './layout/typography.js'
import { installMarks } from './editor/marksview.js'
import { PasteFilters } from './editor/paste.js'
import { DocumentEditor } from './editor/document.js'
import { quickNotesBar } from './ui/notes/quicknotes.js'
import { installWordObjects } from './word/wordobjects.js'
import { openHeadPanel } from './ui/shell/ribbon/headingtools.js'
import { TitleBar } from './ui/shell/titlebar.js'
import { familiarUi, syncVisualFlags } from './ui/shell/visual-flags.js'
import { installPageGuide } from './ui/shell/pageguide.js'
import { templateNames } from './doc/notetypes.js'
import { StatusBar } from './ui/shell/statusbar.js'
import { Workspace } from './ui/shell/workspace.js'
import { NotePanel } from './ui/notes/notepanel.js'
import { FootnoteArea } from './ui/notes/footarea.js'
import { PageWrite } from './ui/pages/pagewrite.js'
import { watchBookHeads, watchWritingHeads } from './ui/pages/headclick.js'
import { watchAutoAlign } from './ui/pages/colalign.js'
import { Ruler } from './ui/pages/ruler.js'
import { gotoDialog, readyPages } from './ui/view/gotodlg.js'
import { installKeyTips } from './ui/view/keytips.js'
import { manyPages } from './ui/view/zoomfit.js'
import { buildRibbon } from './ui/shell/ribbon.js'
import { installFontPicker } from './ui/fontpicker.js'
import { WordBar } from './ui/shell/wordbar.js'
import { AlertBar } from './ui/shell/alertbar.js'
import { installFinalBar } from './ui/shell/finalbar.js'
import { installGapBar } from './ui/shell/gapbar.js'
import { installErrorLog, errorReport } from './ui/shell/errreport.js'
import { createPageView } from './ui/pages/pageview.js'
import { createOutline } from './ui/shell/outline.js'
import { createNotesDesk } from './ui/notes/notesdesk.js'
import { createFind } from './ui/shell/find.js'
import { openPalette } from './ui/shell/palette.js'
import { layoutTrial } from './ui/pages/layoutTrial.js'
import { proofReview } from './ui/pages/proofReview.js'
import { bookmarks } from './ui/bookmarks.js'
import { openNotesForm } from './ui/notes/notesform.js'
import { LeafletView } from './ui/leaflet/leafview.js'
import { newDocDialog } from './ui/leaflet/newdoc.js'
import { layoutSettingsDialog } from './ui/dialogs/layoutsettings.js'
import { guideDialog } from './ui/dialogs/guide.js'
import {
  settingsDialog,
  paraDialog,
  fontDialog,
  versionsDialog,
  libraryDialog,
  wordCount,
  helpDialog
} from './ui/dialogs.js'
import { toast } from './ui/dom.js'
import { openExamples } from './doc/examples.js'
import { backup, restore, compare } from './io/archive.js'
import { moveNote, addQuery, queries } from './editor/workbench.js'
import { installTools, toolsDialog } from './extensions/tools.js'
import { pluginsDialog } from './plugins/dialog.js'
import { bodyNotesDialog } from './ui/styles/bodynotes.js'
import { installPluginCommands } from './plugins/commands.js'
import { syncFolderPlugins } from './plugins/folder.js'
import { refreshShared } from './io/layoutstore.js'
import { startBackgroundPlugins } from './plugins/host.js'
import { confirmInstall } from './plugins/dialog.js'
import { newTextStyle } from './ui/styles/textstyle.js'
import { editStyleCard } from './ui/styles/stylecard.js'
import { BracketsDialog } from './ui/styles/brackets.js'
import { TextTools, openSpecialChars } from './ui/styles/texttools.js'
import { Startup } from './app/startup.js'
import { printCurrent, printWriting, writingPrintSelected } from './ui/pages/printmode.js'
import { installContextMenus } from './ui/contextmenu.js'
import { installMiniBar } from './ui/minibar/bar.js'
import { GlobalEvents } from './app/globalevents.js'
import { printLayoutOn, setPrintLayout, PRINT_TPL, BASIC_TPL } from './ui/pages/printlayout.js'
import { narrowStart } from './ui/shell/narrow.js'
import { useMyLayout, saveLayoutAsTemplate, importLayoutTemplates } from './ui/dialogs/mylayouts.js'
import { layoutWizard } from './ui/dialogs/layoutwizard.js'
import { layoutMaker } from './ui/dialogs/layoutmaker.js'
import { MINE } from './doc/mylayout.js'
import { PRINTED_PAGES } from './doc/readypages.js'
import { setLanguage, syncWording } from './ui/i18n/translate.js'

setNumberReorderSource(() => !!app.meta?.settings?.numReorder)

const TEMPLATE_NAMES = {
  parallel: 'טקסט מקביל',
  regular: 'רגיל',
  classic: 'ספר קלאסי',
  mb: 'משנה ברורה',
  sa: OLD_NAMES.sa,
  gemara: OLD_NAMES.gemara,
  ...Object.fromEntries(Object.entries(PRINTED_PAGES).map(([k, t]) => [k, t.name]))
}

window.__ky = app // לבדיקות
app.schema = schema
app.newId = newId
app.makeState = DocumentEditor.makeState
app.handleKey = handleKey
PasteFilters.install(app)

class KtavYadApp {
  async boot() {
    // השרת המקומי של המפעיל – טיוטות והעדפות בדיסק
    try {
      if (await initDisk()) useDiskStore()
    } catch (e) {
      console.error('disk', e)
    }
    app.disk = disk
    app.prefs = loadPrefs()
    app.savePrefs = () => savePrefs(app.prefs)
    // העדפות ישנות או שבורות תוקנו בטעינה – שומרים מיד (ונרשם לאבחון)
    if (prefsFixed.length) {
      console.warn('prefs fixed', prefsFixed)
      app.prefsFixed = prefsFixed
      app.savePrefs()
    }
    installTools()
    installPluginCommands()
    const prevRun = markRunning()
    app.toast = (m, a, ms) => toast(m, a, ms)
    app.applyTheme = KtavYadApp.applyTheme
    KtavYadApp.applyTheme()
    // לפני בניית הממשק – כל מה שנבנה מתורגם כבר כשהוא נוסף
    setLanguage(app.prefs.uiLang)

    // כל שלב בנפרד – תקלה בשלב אחד לא עוצרת את הטעינה
    const step = (name, f) => {
      try {
        f()
      } catch (e) {
        console.error('boot.' + name, e)
        app.bootErrors = (app.bootErrors || []).concat(name + ': ' + (e?.message || e))
        app.logError?.(e, 'boot.' + name)
      }
    }
    step('shell', () => this.buildShell())
    step('components', () => this.buildComponents())
    step('api', () => this.exposeApi())
    step('errlog', () => installErrorLog())
    step('events', () => GlobalEvents.install())
    step('ctxmenu', () => installContextMenus())
    step('minibar', () => installMiniBar())
    step('zoom', () => this.ws.installZoomGestures())
    step('linebox', () => installLineBox(app))
    step('typography', () => installTypography(app))
    step('marks', () => installMarks())
    step('keytips', () => installKeyTips())
    step('narrow', () => narrowStart()) // חלון צר: ברירת מחדל לפתיחה (ui/shell/narrow.js)
    step('layout', () => this.ws.applyLayout())
    new Startup(prevRun)
      .run()
      .catch(e => {
        console.error('startup', e)
        app.logError?.(e, 'startup')
      })
      // תוספים שהותקנו במתקין משלהם – אחרי שהחיבור כבר פתוח
      .then(() => syncFolderPlugins(confirmInstall))
      .then(startBackgroundPlugins)
      .catch(e => console.error('plugins', e))
    // תבניות שנשמרו בתוכנה אחרת של רושם מופיעות כשחוזרים לחלון
    const shared = () => refreshShared().catch(e => console.error('shared templates', e))
    shared()
    window.addEventListener('focus', shared)
  }

  // שלד הממשק: כותרת, רצועת כלים, חלוניות ושורת מצב
  buildShell() {
    this.titlebar = new TitleBar()
    this.ws = new Workspace()
    this.status = new StatusBar({
      setView: v => this.ws.setView(v),
      zoom: d => this.ws.zoom(d),
      zoomTo: z => this.ws.zoomTo(z),
      toggleSide: () => this.ws.toggleOutline(),
      writeLayout: mode => this.ws.setWriteLayout(mode, { ask: true })
    })
    import('./ui/pages/preflight.js').then(m => m.installPreflightBadge(this.status))
    this.rtabs = document.createElement('div')
    this.rtabs.className = 'ribbon-tabs'
    this.ribbon = document.createElement('div')
    this.ribbon.className = 'ribbon'
    this.wordBar = new WordBar()
    this.alertBar = new AlertBar() // פס התראה קבוע
    app.alert = (key, msg, actions, opts) => this.alertBar.show(key, msg, actions, opts)
    app.clearAlert = key => this.alertBar.clear(key)
    installFinalBar()
    installGapBar()
    document.body.append(
      this.titlebar.el,
      this.rtabs,
      this.ribbon,
      this.titlebar.docbar,
      this.wordBar.el,
      this.alertBar.el,
      quickNotesBar(),
      this.ws.el,
      this.status.el
    )
    this.notePanel = new NotePanel()
    this.ws.editorPane.append(this.notePanel.el)
    app.notePanel = this.notePanel
  }

  buildComponents() {
    const ws = this.ws
    this.editor = new DocumentEditor(ws.paper).install()
    installWordObjects()
    this.pv = app.pv = createPageView(ws.pagesPane)
    this.outline = createOutline(ws.outlinePane, ws.dockBody)
    this.desk = app.desk = createNotesDesk(ws.deskPane)
    app.footArea = new FootnoteArea(ws.paper)
    app.pageWrite = new PageWrite(ws)
    watchWritingHeads(app.pageWrite)
    watchBookHeads(ws.pagesPane)
    watchAutoAlign()
    new Ruler(ws)
    installPageBackdrop(ws.paper)
    // חלון העלון (עימוד חופשי) במקום חלון הכתיבה כשהמסמך הוא עלון
    app.leaflet = new LeafletView(ws)
    ws.el.insertBefore(app.leaflet.pane, ws.editorPane)
    this.find = createFind(ws.editorPane, this.outline)
    installFontPicker()
    buildRibbon(this.rtabs, this.ribbon)
    ws.attach({ status: this.status, pv: this.pv, outline: this.outline, desk: this.desk })
    installPageGuide(ws)
  }

  // app.ui ו־app.file – הממשק שהפקודות, הרצועה והדיאלוגים קוראים לו
  exposeApi() {
    const { ws, pv, outline, find } = this
    const setView = v => ws.setView(v),
      applyLayout = () => ws.applyLayout()
    app.ui = {
      layoutTrial,
      bookmarks,
      proofReview,
      backup,
      restore,
      compare,
      moveNote,
      addQuery,
      queries,
      toolsDialog,
      pluginsDialog,
      bodyNotes: bodyNotesDialog,
      saveLayoutTemplate: saveLayoutAsTemplate,
      importLayoutTemplates,
      layoutWizard: id => layoutWizard(id),
      layoutMaker: id => layoutMaker(id),
      docTemplate: () => layoutMaker(null, { own: true }),
      palette: openPalette,
      find: r => find.open(r),
      settings: tab => settingsDialog(tab),
      // בסידור המוכר – חלון אחד לכל העימוד; בקודם – הנושא שבהגדרות
      layoutSettings: topic => (familiarUi() ? layoutSettingsDialog(topic) : settingsDialog('layout')),
      versions: versionsDialog,
      library: libraryDialog,
      // בחירה בין הדפסת עימוד הספר לדפי הכתיבה
      print: printCurrent,
      printWriting,
      writingPrintSelected,
      printBook: () => pv.print(),
      newDoc: cat => newDocDialog(cat),
      toggleOutline: () => ws.toggleOutline(),
      togglePages: () => ws.togglePages(),
      writeLayout: (m, o) => ws.setWriteLayout(m, o),
      onPage: on => ws.setOnPage(on),
      setView,
      zoom: d => ws.zoom(d),
      zoomTo: z => ws.zoomTo(z),
      zoomFit: mode => ws.zoomFit(mode),
      manyPages: (cols, rows) => manyPages(ws, cols, rows),
      applyLayout,
      focusMode: () => document.body.classList.toggle('focus'),
      wordCount,
      paraDialog,
      fontDialog,
      help: () => (familiarUi() ? guideDialog() : helpDialog()),
      guide: id => guideDialog(id),
      orphans: () => {
        acceptPref(app.prefs, 'outline')
        app.prefs.outline = true
        app.prefs.outlineTab = 'orphans'
        app.savePrefs()
        applyLayout()
        outline.render()
      },
      pageStep: async d => {
        const now = await readyPages()
        now?.goto(Math.max(0, Math.min(now.count - 1, (d > 0 ? now.last() : now.visible()) + d)))
      },
      gotoPage: gotoDialog,
      headingGallery: () => {
        app.prefs.ribbonTab = 'headings'
        app.savePrefs()
        app.emit('ribbon')
        openHeadPanel()
      },
      // "פריסת הדפסה" ברשימת התבניות. תבנית בחיבור בפריסת הדפסה – ממשיכים לכתוב בפריסת הדפסה, והעימוד וההדפסה לפי התבנית
      // הצורות של מסך הפתיחה, על החיבור הפתוח (ui/shell/pageshapes.js)
      setPageShape: id =>
        id === 'plain'
          ? app.ui.setTemplate('regular', { plain: true })
          : app.ui.setTemplate(shapeTemplate(id, app.meta)),
      setTemplate: (t, opts = {}) => {
        if (t === BASIC_TPL) {
          if (!printLayoutOn()) setPrintLayout(true)
          basicChosen(app.meta)
          app.metaChanged()
          toast('העימוד: עימוד בסיסי – לפי מה שנקבע בפריסת ההדפסה, במנוע העימוד התורני.')
          if (app.prefs.view === 'write') setView('split')
          return
        }
        if (t === PRINT_TPL) {
          if (printLayoutOn()) {
            delete app.meta.settings.plPaginate
            app.metaChanged()
            toast('העימוד: פריסת הדפסה – דפי הכתיבה הם מה שיודפס.')
          } else setPrintLayout(true)
          return
        }
        // בפריסת הדפסה טורי הגוף שייכים לחיבור ולא לתבנית – נשמרים במעבר לתבנית אחרת
        const B = app.meta.layout.body || {},
          keep = printLayoutOn() && !opts.ownCols ? { columns: B.columns, colGap: B.colGap, colRule: B.colRule } : null
        let name = TEMPLATE_NAMES[t]
        // "מסמך רגיל" בפריסת הדפסה חוזר לעימוד של חיבור חדש (applyNewDocLayout)
        const plain = opts.plain && printLayoutOn()
        if (t.startsWith(MINE)) {
          name = useMyLayout(app.meta, t)
          if (!name) return toast('התבנית לא נמצאה.')
        } else if (switchTemplate(app.meta, t)) mbStyles(app.meta, app.view.state.doc)
        if (keep) {
          const body = (app.meta.layout.body = app.meta.layout.body || {})
          for (const [k, v] of Object.entries(keep))
            if (v == null) delete body[k]
            else body[k] = v
        }
        if (plain) basicChosen(app.meta)
        else if (printLayoutOn()) app.meta.settings.plPaginate = 'template'
        if (familiarUi()) templateNames(app.meta)
        app.metaChanged()
        toast(plain ? 'הדף חזר להיות מסמך רגיל. התוכן לא השתנה.' : 'תבנית העימוד: ' + name + '. התוכן לא השתנה.')
        if (app.prefs.view === 'write' && !plain) setView('split')
      },
      restoreOrphan: F.restoreOrphan,
      dropOrphan: F.dropOrphan,
      brackets: () => BracketsDialog.open(),
      textStyle: newTextStyle,
      textTools: () => TextTools.open(),
      specialChars: () => openSpecialChars(),
      headingStyle: level =>
        editStyleCard({ kind: 'heading', id: 'h' + level, st: app.meta.styles.heading[level], name: 'כותרת ' + level }),
      stylesPane: find => outline.show('styles', find === 'find'),
      sidePane: t => outline.show(t), // פתיחת החלונית בלשונית (למשל הערות מגיה)
      openLeft: t => ws.setLeftTab(t), // תוסף בצד שמאל, במקום העימוד
      notesForm: () => openNotesForm(),
      errorReport
    }
    app.file = {
      convertWord: () => F.convertWord(),
      save: F.save,
      saveAs: F.saveAs,
      open: F.open,
      newDoc: F.newDoc,
      openSample: openExamples,
      snapshot: F.snapshot,
      exportAs: F.exportAs,
      openVersion: F.openVersion,
      openDraft: F.openDraft,
      addTab: F.addTab,
      makeTab: F.makeTab,
      downloadDraft: F.downloadDraft,
      openText: F.openText,
      closeTab: F.closeTab,
      switchTab: F.switchTab,
      exitApp: F.exitApp
    }
  }

  static applyTheme() {
    syncVisualFlags(document.body, app.prefs)
    syncWording(app.prefs.uiLang)
    document.body.classList.remove('theme-dark', 'theme-sepia')
    showGridlines()
    showCommentMarks()
    if (app.prefs.theme === 'dark') document.body.classList.add('theme-dark')
    if (app.prefs.theme === 'sepia') document.body.classList.add('theme-sepia')
    document.body.classList.toggle('show-marks', !!app.prefs.showMarks)
    document.body.classList.toggle('look-office', app.prefs.look !== 'classic')
    // מראה ניסיוני: תג העיצוב שלו פעיל במקום תג המראה הרגיל (build.py)
    const lab = !!app.prefs.lookLab
    document.getElementById('ky-look')?.setAttribute('media', lab ? 'not all' : 'all')
    document.getElementById('ky-look-lab')?.setAttribute('media', lab ? 'all' : 'not all')
    document.body.classList.toggle('look-lab', lab)
  }
}

const boot = () => {
  app.instance = new KtavYadApp()
  app.instance.boot().catch(e => console.error('boot', e))
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot)
else boot()
