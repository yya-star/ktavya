// ״כתביא״ – נקודת הכניסה. מרכיבה את הממשק מתוך המחלקות שבתיקיות ui/, editor/ ו־app/.
import { app } from './ctx.js'
import { newId } from './util.js'
import { schema } from './doc/schema.js'
import { loadPrefs, savePrefs, markRunning } from './io/storage.js'
import { switchTemplate } from './doc/model.js'
import * as F from './io/fileops.js'
import { handleKey } from './commands.js'
import { installLineBox } from './editor/linebox.js'
import { installTypography } from './layout/typography.js'
import { PasteFilters } from './editor/paste.js'
import { DocumentEditor } from './editor/document.js'
import { quickNotesBar } from './ui/notes/quicknotes.js'
import { installWordObjects } from './word/wordobjects.js'
import { TitleBar } from './ui/shell/titlebar.js'
import { StatusBar } from './ui/shell/statusbar.js'
import { Workspace } from './ui/shell/workspace.js'
import { NotePanel } from './ui/notes/notepanel.js'
import { FootnoteArea } from './ui/notes/footarea.js'
import { PageWrite } from './ui/pages/pagewrite.js'
import { buildRibbon } from './ui/shell/ribbon.js'
import { WordBar } from './ui/shell/wordbar.js'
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
import { settingsDialog, paraDialog, fontDialog, versionsDialog, libraryDialog, wordCount, helpDialog } from './ui/dialogs.js'
import { toast, promptDlg } from './ui/dom.js'
import { openExamples } from './doc/examples.js'
import { backup, restore, compare } from './io/archive.js'
import { moveNote, addQuery, queries } from './editor/workbench.js'
import { installTools, toolsDialog } from './extensions/tools.js'
import { BracketsDialog } from './ui/styles/brackets.js'
import { TextTools, openSpecialChars } from './ui/styles/texttools.js'
import { Startup } from './app/startup.js'
import { GlobalEvents } from './app/globalevents.js'

const TEMPLATE_NAMES = { parallel: 'טקסט מקביל', regular: 'רגיל', mb: 'משנה ברורה', sa: 'שולחן ערוך', gemara: 'דף גמרא' }

window.__ky = app // לבדיקות
app.schema = schema
app.newId = newId
app.makeState = DocumentEditor.makeState
app.handleKey = handleKey
PasteFilters.install(app)

class KtavYadApp {
  boot() {
    app.prefs = loadPrefs()
    app.savePrefs = () => savePrefs(app.prefs)
    installTools()
    const prevRun = markRunning()
    app.toast = (m, a, ms) => toast(m, a, ms)
    app.applyTheme = KtavYadApp.applyTheme
    KtavYadApp.applyTheme()

    this.buildShell()
    this.buildComponents()
    this.exposeApi()
    installErrorLog()
    GlobalEvents.install()
    this.ws.installZoomGestures()
    installLineBox(app)
    installTypography(app)
    this.ws.applyLayout()
    new Startup(prevRun).run()
  }

  // שלד הממשק: כותרת, רצועת כלים, חלוניות ושורת מצב
  buildShell() {
    this.titlebar = new TitleBar()
    this.ws = new Workspace()
    this.status = new StatusBar({ setView: v => this.ws.setView(v), zoom: d => this.ws.zoom(d), toggleSide: () => this.ws.toggleOutline(), writeLayout: () => this.ws.setWriteLayout() })
    import('./ui/pages/preflight.js').then(m => m.installPreflightBadge(this.status))
    this.rtabs = document.createElement('div'); this.rtabs.className = 'ribbon-tabs'
    this.ribbon = document.createElement('div'); this.ribbon.className = 'ribbon'
    this.wordBar = new WordBar()
    document.body.append(this.titlebar.el, this.rtabs, this.ribbon, this.wordBar.el, quickNotesBar(), this.ws.el, this.status.el)
    this.notePanel = new NotePanel()
    this.ws.editorPane.append(this.notePanel.el)
    app.notePanel = this.notePanel
  }

  buildComponents() {
    const ws = this.ws
    this.editor = new DocumentEditor(ws.paper).install()
    installWordObjects()
    this.pv = app.pv = createPageView(ws.pagesPane)
    this.outline = createOutline(ws.outlinePane)
    this.desk = app.desk = createNotesDesk(ws.deskPane)
    app.footArea = new FootnoteArea(ws.paper)
    app.pageWrite = new PageWrite(ws)
    // 3.0: חלון העלון (עימוד חופשי) במקום חלון הכתיבה כשהמסמך הוא עלון
    app.leaflet = new LeafletView(ws); ws.el.insertBefore(app.leaflet.pane, ws.editorPane)
    this.find = createFind(ws.editorPane)
    buildRibbon(this.rtabs, this.ribbon)
    ws.attach({ status: this.status, pv: this.pv, outline: this.outline, desk: this.desk })
  }

  // app.ui ו־app.file – הממשק שהפקודות, הרצועה והדיאלוגים קוראים לו
  exposeApi() {
    const { ws, pv, outline, find } = this
    const setView = v => ws.setView(v), applyLayout = () => ws.applyLayout()
    const toSplit = () => { if (app.prefs.view === 'write') setView('split') }
    app.ui = {
      layoutTrial, bookmarks, proofReview, backup, restore, compare, moveNote, addQuery, queries, toolsDialog,
      palette: openPalette,
      find: r => find.open(r),
      settings: tab => settingsDialog(tab),
      versions: versionsDialog,
      library: libraryDialog,
      print: () => app.meta?.leaflet ? app.leaflet.print() : pv.print(),
      newDoc: cat => newDocDialog(cat),
      toggleOutline: () => ws.toggleOutline(),
      togglePages: () => ws.togglePages(),
      writeLayout: m => ws.setWriteLayout(m),
      setView, zoom: d => ws.zoom(d), applyLayout,
      focusMode: () => document.body.classList.toggle('focus'),
      wordCount, paraDialog, fontDialog, help: helpDialog,
      orphans: () => { app.prefs.outline = true; app.prefs.outlineTab = 'orphans'; app.savePrefs(); applyLayout(); outline.render() },
      pageStep: d => { toSplit(); pv.gotoPage(Math.max(0, pv.currentPage() + d)) },
      gotoPage: async () => { const n = await promptDlg('קפיצה לעמוד', 'מספר עמוד (ספרות):', ''); if (n && +n > 0) { toSplit(); setTimeout(() => pv.gotoPage(+n - 1), 300) } },
      headingGallery: () => { app.prefs.ribbonTab = 'headings'; app.savePrefs(); app.emit('ribbon') },
      setTemplate: t => { switchTemplate(app.meta, t); app.metaChanged(); toast('תבנית העימוד: ' + TEMPLATE_NAMES[t] + '. התוכן לא השתנה.'); toSplit() },
      restoreOrphan: F.restoreOrphan, dropOrphan: F.dropOrphan,
      brackets: () => BracketsDialog.open(),
      textTools: () => TextTools.open(),
      specialChars: () => openSpecialChars(),
      stylesPane: find => outline.show('styles', find === 'find'),
      notesForm: () => openNotesForm(),
      errorReport,
    }
    app.file = { convertWord: () => F.convertWord(), save: F.save, saveAs: F.saveAs, open: F.open, newDoc: F.newDoc, openSample: openExamples, snapshot: F.snapshot, exportAs: F.exportAs, openVersion: F.openVersion, openDraft: F.openDraft, addTab: F.addTab, makeTab: F.makeTab, downloadDraft: F.downloadDraft, openText: F.openText, closeTab: F.closeTab, exitApp: F.exitApp }
  }

  static applyTheme() {
    document.body.classList.remove('theme-dark', 'theme-sepia')
    if (app.prefs.theme === 'dark') document.body.classList.add('theme-dark')
    if (app.prefs.theme === 'sepia') document.body.classList.add('theme-sepia')
    document.body.classList.toggle('show-marks', !!app.prefs.showMarks)
  }
}

const boot = () => { app.instance = new KtavYadApp(); app.instance.boot() }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot)
else boot()
