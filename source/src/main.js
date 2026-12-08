// ״כתביא״ – נקודת הכניסה. מרכיבה את הממשק מתוך המחלקות שבתיקיות ui/, editor/ ו־app/.
import { app } from './ctx.js'
import { newId } from './util.js'
import { schema } from './schema.js'
import { loadPrefs, savePrefs, markRunning } from './storage.js'
import { switchTemplate } from './model.js'
import * as F from './fileops.js'
import { handleKey } from './commands.js'
import { installLineBox } from './editor/linebox.js'
import { installTypography } from './layout/typography.js'
import { PasteFilters } from './editor/paste.js'
import { DocumentEditor } from './editor/document.js'
import { TitleBar } from './ui/titlebar.js'
import { StatusBar } from './ui/statusbar.js'
import { Workspace } from './ui/workspace.js'
import { NotePanel } from './ui/notepanel.js'
import { FootnoteArea } from './ui/footarea.js'
import { buildRibbon } from './ui/ribbon.js'
import { createPageView } from './ui/pageview.js'
import { createOutline } from './ui/outline.js'
import { createNotesDesk } from './ui/notesdesk.js'
import { createFind } from './ui/find.js'
import { openPalette } from './ui/palette.js'
import { layoutTrial } from './ui/layoutTrial.js'
import { proofReview } from './ui/proofReview.js'
import { bookmarks } from './ui/bookmarks.js'
import { openNotesForm } from './ui/notesform.js'
import { settingsDialog, paraDialog, fontDialog, versionsDialog, libraryDialog, wordCount, helpDialog } from './ui/dialogs.js'
import { toast, promptDlg } from './ui/dom.js'
import { openExamples } from './examples.js'
import { backup, restore, compare } from './archive.js'
import { moveNote, addQuery, queries } from './workbench.js'
import { installTools, toolsDialog } from './extensions/tools.js'
import { BracketsDialog } from './ui/brackets.js'
import { TextTools, openSpecialChars } from './ui/texttools.js'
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
    this.status = new StatusBar({ setView: v => this.ws.setView(v), zoom: d => this.ws.zoom(d), toggleSide: () => this.ws.toggleOutline() })
    this.rtabs = document.createElement('div'); this.rtabs.className = 'ribbon-tabs'
    this.ribbon = document.createElement('div'); this.ribbon.className = 'ribbon'
    document.body.append(this.titlebar.el, this.rtabs, this.ribbon, this.ws.el, this.status.el)
    this.notePanel = new NotePanel()
    this.ws.editorPane.append(this.notePanel.el)
    app.notePanel = this.notePanel
  }

  buildComponents() {
    const ws = this.ws
    this.editor = new DocumentEditor(ws.paper).install()
    this.pv = app.pv = createPageView(ws.pagesPane)
    this.outline = createOutline(ws.outlinePane)
    this.desk = app.desk = createNotesDesk(ws.deskPane)
    app.footArea = new FootnoteArea(ws.paper)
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
      print: () => pv.print(),
      toggleOutline: () => ws.toggleOutline(),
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
    }
    app.file = { save: F.save, saveAs: F.saveAs, open: F.open, newDoc: F.newDoc, openSample: openExamples, snapshot: F.snapshot, exportAs: F.exportAs, openVersion: F.openVersion, openDraft: F.openDraft, downloadDraft: F.downloadDraft, openText: F.openText }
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
