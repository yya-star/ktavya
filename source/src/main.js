// ״כתב יד״ – נקודת הכניסה
import { EditorState, Plugin } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { Fragment, Slice } from 'prosemirror-model'
import { history } from 'prosemirror-history'
import { keymap } from 'prosemirror-keymap'
import { baseKeymap } from 'prosemirror-commands'
import { dropCursor } from 'prosemirror-dropcursor'
import { gapCursor } from 'prosemirror-gapcursor'
import { tableEditing } from 'prosemirror-tables'
import {gapPlugin,installLineBox} from './editor/linebox.js'
import {openExamples} from './examples.js'
import {backup,restore,compare} from './archive.js'
import {MetadataStep} from './editor/metastep.js'
import {moveNote,addQuery,queries} from './workbench.js'
import {installTools,toolsDialog} from './extensions/tools.js'
import { schema } from './schema.js'
import { installTypography } from './layout/typography.js'
import { app } from './ctx.js'
import { el, debounce, newId } from './util.js'
import { idPlugin, numberingPlugin, orphanPlugin, orphanKey, refreshNoteLabels } from './editor/plugins.js'
import { NoteView, createNote, closeNote, openNoteViews, keyName } from './editor/notes.js'
import { FootnoteArea } from './ui/footarea.js'
import { handleKey, editingKeys, invalidateKeys, runCommand } from './commands.js'
import { docCSS } from './docstyles.js'
import { loadPrefs, savePrefs, store, markRunning, parseFile } from './storage.js'
import { switchTemplate } from './model.js'
import * as F from './fileops.js'
import {layoutTrial} from './ui/layoutTrial.js'
import {proofReview} from './ui/proofReview.js'
import {bookmarks} from './ui/bookmarks.js'
import { buildRibbon } from './ui/ribbon.js'
import { createPageView } from './ui/pageview.js'
import { createOutline } from './ui/outline.js'
import { createNotesDesk } from './ui/notesdesk.js'
import { createFind, findPlugin } from './ui/find.js'
import { openPalette } from './ui/palette.js'
import { settingsDialog, paraDialog, fontDialog, versionsDialog, libraryDialog, wordCount, helpDialog } from './ui/dialogs.js'
import { dialog, toast, promptDlg, menu } from './ui/dom.js'

window.__ky = app // לבדיקות
app.schema = schema
app.newId = newId

function plugins() {
  return [
    new Plugin({ props: { handleKeyDown: (v, e) => handleKey(v, e) } }),
    keymap(editingKeys()),
    keymap(baseKeymap),
    history({ depth: 500, newGroupDelay: 600 }),
    dropCursor({ color: '#b8862f' }),
    gapCursor(),
    tableEditing(),
    idPlugin,
    numberingPlugin,
    orphanPlugin,
    findPlugin, gapPlugin,
  ]
}

app.makeState = (doc, orphans) => EditorState.create({ doc, plugins: plugins(), orphans })

// ---------- הדבקה והעתקה ----------
function regenIds(slice) {
  const map = {}
  slice.content.descendants(n => { if (n.type.name === 'note' && n.attrs.id) map[n.attrs.id] = newId('n'); return true })
  const rebuild = frag => {
    const out = []
    frag.forEach(n => {
      let marks = n.marks.map(m => m.type.name === 'anchor' && map[m.attrs.nid] ? schema.marks.anchor.create({ nid: map[m.attrs.nid] }) : m)
      if (n.isText) { out.push(n.mark(marks)); return }
      let attrs = n.attrs
      if ('id' in attrs) attrs = { ...attrs, id: n.type.name === 'note' ? (map[attrs.id] || newId('n')) : (attrs.id ? newId('b') : null) }
      out.push(n.type.create(attrs, rebuild(n.content), marks))
    })
    return Fragment.from(out)
  }
  return new Slice(rebuild(slice.content), slice.openStart, slice.openEnd)
}
function stripNotes(slice) {
  const rebuild = frag => {
    const out = []
    frag.forEach(n => {
      if (n.type.name === 'note') return
      const marks = n.marks.filter(m => m.type.name !== 'anchor')
      if (n.isText) out.push(n.mark(marks))
      else out.push(n.type.create(n.attrs, rebuild(n.content), marks))
    })
    return Fragment.from(out)
  }
  return new Slice(rebuild(slice.content), slice.openStart, slice.openEnd)
}
const KEEP_MARKS = new Set(['bold', 'italic', 'underline', 'sup', 'sub', 'anchor', 'dibur', 'source', 'quote', 'spaced', 'rashi', 'inline_note'])
function matchStyle(slice) {
  const rebuild = frag => {
    const out = []
    frag.forEach(n => {
      const marks = n.marks.filter(m => KEEP_MARKS.has(m.type.name))
      if (n.isText) { out.push(n.mark(marks)); return }
      let attrs = n.attrs
      if (n.isTextblock) attrs = { ...attrs, style: null, align: null, font: null, size: null, lineHeight: null, spaceBefore: null, spaceAfter: null, indent: null, firstIndent: null }
      out.push(n.type.create(attrs, rebuild(n.content), marks))
    })
    return Fragment.from(out)
  }
  return new Slice(rebuild(slice.content), slice.openStart, slice.openEnd)
}
app.transformPasted = (slice) => regenIds(slice)
app.handlePaste = (view, event, slice) => {
  const html = event.clipboardData && event.clipboardData.getData('text/html')
  const internal = html && html.includes('data-pm-slice')
  if (!internal && html && app.meta.settings.pasteMode === 'match') {
    view.dispatch(view.state.tr.replaceSelection(matchStyle(slice)).scrollIntoView())
    return true
  }
  return false
}
app.triggerInput = (view, text) => {
  if (!app.meta.settings.triggers) return false
  const s = app.meta.systems.find(x => x.open && x.open === text)
  if (!s) return false
  app.lastSys = s.id
  return createNote(view, s.id)
}
app.handleKey = handleKey

// ---------- בניית הממשק ----------
function boot() {
  app.prefs = loadPrefs()
  app.savePrefs = () => savePrefs(app.prefs)
  installTools()
  const prevRun = markRunning()
  app.toast = (m, a, ms) => toast(m, a, ms)
  applyTheme()

  const brand = el('div', { class: 'brand', title: 'כתב יד 1.7 – מעבד תמלילים תורני' }, 'כְּתַב יָד')
  const tabsEl = el('div', { class: 'doctabs' })
  const saveEl = el('button', { class: 'savestate',onclick:()=>{
    const tab=app.tab
    const time=value=>value ? new Date(value).toLocaleTimeString('he-IL') : 'אין רישום בהפעלה זו'
    dialog({title:'שמירת החיבור · '+tab.meta.title,size:'small',body:el('div',{},
      el('p',{},'טיוטה בדפדפן · '+time(tab.lastDraftSave)),
      el('p',{},(tab.downloaded?'עותק נשלח להורדה · ':'שמירה מאומתת בהפעלה זו · ')+time(tab.lastFileSave)),
      el('p',{},tab.dirty?'יש עריכה שטרם נשמרה לקובץ':'אין שינויים ממתינים לקובץ')),
      buttons:[{label:'שמירה בשם',cls:'pri',click:close=>{close();return F.saveAs()}},{label:'היסטוריית החיבור',click:close=>{close();return versionsDialog()}},{label:'סגירה'}]})
  } })
  // סרגל גישה מהירה: תמיד גלוי ליד הלשוניות (כמו בגרסה הראשונה)
  const qbtn = (cmd, ic, title) => el('button', { class: 'tb-btn', title, onclick: () => runCommand(cmd) }, ic)
  const newTabBtn = el('button', { class: 'newtab', title: 'חיבור חדש (Alt+N)', onclick: () => runCommand('new') }, '+')
  const qa = el('div', { class: 'qa', role: 'toolbar', 'aria-label': 'גישה מהירה' },
    qbtn('open', '📂', 'פתיחה (Ctrl+O)'), qbtn('save', '💾', 'שמירה (Ctrl+S)'), el('span', { class: 'qa-sep' }),
    qbtn('undo', '↶', 'ביטול (Ctrl+Z)'), qbtn('redo', '↷', 'ביצוע מחדש (Ctrl+Y)'), el('span', { class: 'qa-sep' }),
    saveEl, qbtn('help', '?', 'עזרה'))
  const titlebar = el('div', { class: 'titlebar' }, brand, tabsEl, newTabBtn, qa)
  const rtabs = el('div', { class: 'ribbon-tabs' })
  const ribbon = el('div', { class: 'ribbon' })
  const outlinePane = el('div', { class: 'outline' })
  const editorPane = el('div', { class: 'editor-pane' })
  const paper = el('div', { class: 'paper' })
  editorPane.append(paper)
  const pagesPane = el('div', { class: 'pages-pane' })
  const deskPane = el('div', { class: 'desk-pane hidden' })
  // לשונית שליפה בקצה חלונית הצד: לחיצה מחביאה או שולפת את החלונית
  const sideHandle = el('button', { class: 'side-handle', title: 'הצגה/הסתרה של חלונית הצד (Ctrl+\\)', onclick: () => app.ui.toggleOutline() }, el('span', {}, 'מבנה · ביאורים'))
  const main = el('div', { class: 'main' }, outlinePane, sideHandle, editorPane, deskPane, pagesPane)
  const stWords = el('span', {}), stNotes = el('span', {}), stPages = el('span', {}), stPos = el('span', {})
  const viewBtns = {}
  const statusControls = el('div', {class:'status-controls'}, stWords, stNotes, stPages, stPos, el('span', { class: 'sp' }),
    ...[['write', '✎ כתיבה'], ['split', '✎▯ כתיבה ועימוד'], ['pages', '▯▯ עמודים'], ['notes', '❖ ביאורים']].map(([k, n]) => (viewBtns[k] = el('button', { onclick: () => setView(k), title: { write: 'F5', split: 'F6', pages: 'F7', notes: 'F8 – עריכת כל הביאורים ברצף' }[k] }, n))),
    el('button', { onclick: () => zoom(-1), title: 'הקטנה' }, '−'), app._zoomV = el('span', { class: 'zoomv' }), el('button', { onclick: () => zoom(1), title: 'הגדלה' }, '+'))
  const sideBtn = el('button', { class: 'side-toggle', onclick: () => app.ui.toggleOutline(), title: 'הצגה/הסתרה של חלונית הצד (Ctrl+\\)' }, '☰ חלונית צד')
  statusControls.prepend(sideBtn)
  const status=el('div',{class:'status'},statusControls)
  const divider=el('div',{class:'pane-resizer',role:'separator',tabindex:'0',title:'רוחב חלון הכתיבה', 'aria-label':'רוחב חלון הכתיבה'})
  main.insertBefore(divider,pagesPane)
  function splitSize(value){const v=Math.max(.24,Math.min(.76,value));main.style.setProperty('--write-frac',v);app.prefs.writeFrac=v;app.savePrefs()}
  divider.onpointerdown=e=>{divider.setPointerCapture(e.pointerId);e.preventDefault()}
  divider.onpointermove=e=>{if(divider.hasPointerCapture(e.pointerId)){const r=editorPane.getBoundingClientRect();splitSize((r.right-e.clientX)/(editorPane.clientWidth+pagesPane.clientWidth))}}
  divider.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){splitSize((app.prefs.writeFrac||.5)+(e.key==='ArrowLeft'?.03:-.03));e.preventDefault()}}
  main.style.setProperty('--write-frac',app.prefs.writeFrac||.5)
  const styleEl = el('style', { id: 'doc-css' })
  document.head.append(styleEl)
  document.body.append(titlebar, rtabs, ribbon, main, status)

  // חלונית הערה תחתונה
  const npHead = el('div', { class: 'note-panel-head' })
  const npBody = el('div', { class: 'note-panel-body' })
  const notePanel = el('div', { class: 'note-panel' }, npHead, npBody)
  editorPane.append(notePanel)
  app.notePanel = {
    open(nv, sys) {
      npHead.innerHTML = ''
      const l = app.labels.get(nv.node.attrs.id)
      notePanel.style.setProperty('--nc', sys.color)
      npHead.append(el('b', { style: { color: sys.color } }, sys.name), el('span', { style: { fontFamily: '"Frank Ruhl Libre"', fontWeight: 700 } }, l ? l.label : ''), el('span', { class: 'hint', style: { margin: 0, marginInlineStart: 'auto' } }, 'Esc או ' + keyName(sys.key) + ' לחזרה לטקסט'), el('button', { class: 'np-close', onmousedown: e => { e.preventDefault(); closeNote(nv) } }, '✕'))
      npBody.innerHTML = ''
      const box = el('div', { class: 'note-panel-body-inner' })
      box.classList.add('note-panel-body')
      npBody.append(box)
      notePanel.classList.add('open')
      return box
    },
    close() { notePanel.classList.remove('open'); npBody.innerHTML = '' },
  }

  // עורך
  app.view = new EditorView(paper, {
    state: EditorState.create({ schema, plugins: plugins() }),
    dispatchTransaction(tr) {
      const before = app.view.state
      const metadata=tr.steps.filter(s=>s instanceof MetadataStep).at(-1)
      if(metadata && app.tab){
        if(JSON.stringify(app.tab.meta)!==metadata.after)Object.assign(app.tab.meta,JSON.parse(metadata.after))
        app.tab.metaSnapshot=metadata.after
        tr.setMeta('metaChanged',true)
      }
      const ns = before.apply(tr)
      app.view.updateState(ns)
      if (app.tab) app.tab.state = ns
      if (ns.doc !== before.doc || tr.getMeta(orphanKey)) {
        F.markChanged()
        app.emit('doc')
        pv.schedule()
      }
      if(metadata){app.applyDocCSS();invalidateKeys();app.refreshNodeViews();refreshNoteLabels();F.markChanged();app.emit('meta');pv.schedule()}
      app.emit('selection')
    },
    nodeViews: { note: (n, v, g) => new NoteView(n, v, g) },
    attributes: { class: 'ky-doc', dir: 'rtl', spellcheck: 'false' },
    handleTextInput: (view, from, to, text) => app.triggerInput(view, text),
    transformPasted: app.transformPasted,
    transformCopied: (slice) => app.meta.settings.copyNotes ? slice : stripNotes(slice),
    handlePaste: app.handlePaste,
    handleDOMEvents: {
      mouseover(view, e) {
        const r = e.target.closest && e.target.closest('.nref')
        paper.querySelectorAll('.ky-anchor.hl').forEach(x => x.classList.remove('hl'))
        if (r) paper.querySelectorAll(`.ky-anchor[data-anchor="${r.dataset.nid}"]`).forEach(x => x.classList.add('hl'))
        return false
      },
      focus() { app.emit('selection'); return false },
    },
  })
  app.refreshNodeViews = () => { app.view.setProps({ nodeViews: { note: (n, v, g) => new NoteView(n, v, g) } }) }
  app.applyDocCSS = () => { styleEl.textContent = docCSS(app.meta, '.ky-doc') }
  app.metaChanged = () => {
    const next=JSON.stringify(app.meta)
    const old=app.tab.metaSnapshot||next
    if(old!==next)app.view.dispatch(app.view.state.tr.step(new MetadataStep(old,next)))
    else{app.applyDocCSS();app.emit('meta');pv.schedule()}

  }

  // רכיבים
  const pv = createPageView(pagesPane)
  app.pv = pv
  const outline = createOutline(outlinePane)
  const desk = createNotesDesk(deskPane)
  app.desk = desk
  app.footArea = new FootnoteArea(paper)
  const find = createFind(editorPane)
  buildRibbon(rtabs, ribbon)

  // לשוניות מסמכים
  function renderTabs() {
    tabsEl.innerHTML = ''
    for (const t of app.tabs) {
      const tab = el('div', { class: 'doctab' + (t === app.tab ? ' active' : ''), title: (t.fileName ? t.fileName : 'לא נשמר לקובץ') + ' – לחיצה כפולה לשינוי שם' },
        el('span', { class: 'dt-title' }, t.meta.title), t.dirty ? el('span', { class: 'dt-dirty', title: 'יש שינויים שלא נשמרו לקובץ' }, '●') : null,
        el('button', { class: 'dt-x', title: 'סגירת הלשונית', onclick: e => { e.stopPropagation(); F.closeTab(t) } }, '✕'))
      tab.addEventListener('click', () => { if (t !== app.tab) F.switchTab(t) })
      tab.addEventListener('dblclick', async () => { const n = await promptDlg('שם החיבור', 'שם החיבור:', t.meta.title); if (n) { t.meta.title = n; if (t === app.tab) { F.markChanged(); document.title = n + ' – כתב יד' } renderTabs() } })
      tabsEl.append(tab)
    }
  }
  app.on('tabs', renderTabs)
  app.on('saved', () => { renderTabs(); renderSave() })

  function renderSave() {
    const t = app.tab
    if (!t) return
    let cls = '', txt = ''
    if (!store.available) { cls = 'err'; txt = '⚠ אין שמירה בדפדפן – שמור לקובץ' }
    else if (t.draftDirty) { txt = 'שומר טיוטה…' }
    else if (t.dirty) { cls = 'warn'; txt = 'טיוטה נשמרה ' + (t.lastDraftSave ? t.lastDraftSave.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) : '') + ' · לא נשמר לקובץ' }
    else { cls = 'ok'; txt = t.downloaded ? 'עותק נשלח להורדה ✓' : t.fileName ? 'נשמר ✓' : 'טיוטה מקומית ✓'; if (t.fileName) saveEl.dataset.file = t.fileName }
    saveEl.className = 'savestate ' + cls
    saveEl.textContent = txt
    saveEl.title = (t.fileName ? 'קובץ: ' + t.fileName + '\n' : '') + 'טיוטה נשמרת אוטומטית בדפדפן. Ctrl+S שומר לקובץ. לחיצה – פרטי שמירה.'
  }

  // שורת מצב
  let countedDoc = null
  const updateStatus = debounce(() => {
    if (!app.view) return
    const doc = app.view.state.doc
    if (countedDoc !== doc) {
      countedDoc = doc
      let words = 0, notes = 0
      function countText(node) {
        let text = ''
        node.forEach(child => {
          if (child.isText) text += child.text
          else if (child.type.name === 'note') { notes++; text += ' '; countText(child) }
          else text += ' '
        })
        words += (text.match(/\S+/g) || []).length
      }
      doc.descendants(node => {
        if (!node.isTextblock) return true
        countText(node)
        return false
      })
      stWords.textContent = words.toLocaleString('he-IL') + ' מילים'
      stNotes.textContent = notes + ' ביאורים'
    }
    const $f = app.view.state.selection.$from
    let blk = null
    for (let d = $f.depth; d >= 0; d--) if ($f.node(d).isTextblock) { blk = $f.node(d); break }
    if (blk) stPos.textContent = blk.type.name === 'heading' ? 'כותרת ' + blk.attrs.level : 'סגנון: ' + ((app.meta.styles.para[blk.attrs.style || app.meta.settings.defaultStyle] || {}).name || '')
    if (app.activeInner) stPos.textContent = 'עורך ביאור: ' + app.sys(app.activeInner.node.attrs.sys).name
  }, 250)
  app.on('selection', updateStatus)
  app.on('layout', r => { stPages.textContent = r.pages.length + ' עמודים' })

  // תצוגות
  function setView(v) {
    const was = app.prefs.view
    if (v === was) return applyLayout()
    if (v === 'notes' && app.activeInner && !app.activeInner.isDesk) closeNote(app.activeInner)
    if (v === 'notes') app.prefs.prevView = was
    app.prefs.view = v; app.savePrefs()
    applyLayout()
    if (v === 'notes') desk.show(); else if (desk.active) desk.hide()
    if (v === 'split' || v === 'pages') pv.run()
  }
  function applyLayout() {
    const v = app.prefs.view
    editorPane.classList.toggle('hidden', v === 'pages' || v === 'notes')
    pagesPane.classList.toggle('hidden', v === 'write' || v === 'notes')
    deskPane.classList.toggle('hidden', v !== 'notes')
    main.classList.toggle('split', v === 'split')
    outlinePane.classList.toggle('hidden', !app.prefs.outline)
    sideBtn.classList.toggle('on', !!app.prefs.outline)
    sideHandle.classList.toggle('closed', !app.prefs.outline); sideHandle.setAttribute('aria-expanded', String(!!app.prefs.outline))
    for (const [k, b] of Object.entries(viewBtns)) b.classList.toggle('on', k === v)
    paper.style.zoom = app.prefs.zoom
    app._zoomV.textContent = 'כתיבה ' + Math.round(app.prefs.zoom * 100) + '%'
    if (app.prefs.outline) outline.render()
  }
  // צביטה בשתי אצבעות על משטח המגע (וגם Ctrl+גלגלת) מגדילה רק את המסמך שמתחת לסמן, לא את כל התוכנה.
  // הדפדפן מדווח על צביטה כ־wheel עם ctrlKey; ביטול ברירת המחדל מונע את הזום של הדפדפן.
  let pinch = 0, pinchFrame = 0
  window.addEventListener('wheel', e => {
    if (!e.ctrlKey) return
    e.preventDefault()
    const inPages = !!e.target.closest?.('.pages-pane')
    pinch += e.deltaY
    if (pinchFrame) return
    pinchFrame = requestAnimationFrame(() => {
      pinchFrame = 0
      const factor = Math.exp(-pinch / 300); pinch = 0
      if (inPages || app.prefs.view === 'pages') pv.setZoom(pv.state.zoom * factor)
      else { app.prefs.zoom = Math.max(0.5, Math.min(2.5, Math.round(app.prefs.zoom * factor * 100) / 100)); app.savePrefs(); applyLayout() }
    })
  }, { passive: false })
  // Ctrl+0 / Ctrl+= / Ctrl+- של הדפדפן עצמו לא יגדילו את הממשק: הפקודות של כתב יד מטפלות בהם
  window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && ['=', '+', '-', '0'].includes(e.key) && !e.defaultPrevented) { e.preventDefault(); zoom(e.key === '0' ? 0 : e.key === '-' ? -1 : 1) } })
  function zoom(d) {
    if (app.prefs.view === 'pages') { if (d === 0) pv.fitWidth(); else pv.setZoom(pv.state.zoom + d * 0.1); return }
    app.prefs.zoom = d === 0 ? 1 : Math.max(0.5, Math.min(2.5, Math.round((app.prefs.zoom + d * 0.1) * 10) / 10))
    app.savePrefs(); applyLayout()
  }

  app.applyTheme = applyTheme
  app.ui = {
    layoutTrial,bookmarks,proofReview,backup,restore,compare,moveNote,addQuery,queries,toolsDialog,
    palette: openPalette,
    find: r => find.open(r),
    settings: tab => settingsDialog(tab),
    versions: versionsDialog,
    library: libraryDialog,
    print: () => pv.print(),
    toggleOutline: () => { app.prefs.outline = !app.prefs.outline; app.savePrefs(); applyLayout() },
    setView, zoom, applyLayout,
    focusMode: () => document.body.classList.toggle('focus'),
    wordCount, paraDialog, fontDialog, help: helpDialog,
    orphans: () => { app.prefs.outline = true; app.prefs.outlineTab = 'orphans'; app.savePrefs(); applyLayout(); outline.render() },
    pageStep: d => { if (app.prefs.view === 'write') setView('split'); pv.gotoPage(Math.max(0, pv.currentPage() + d)) },
    gotoPage: async () => { const n = await promptDlg('קפיצה לעמוד', 'מספר עמוד (ספרות):', ''); if (n && +n > 0) { if (app.prefs.view === 'write') setView('split'); setTimeout(() => pv.gotoPage(+n - 1), 300) } },
    headingGallery: () => { app.prefs.ribbonTab = 'headings'; app.savePrefs(); app.emit('ribbon') },
    setTemplate: t => { switchTemplate(app.meta, t); app.metaChanged(); toast('תבנית העימוד: ' + { parallel:'טקסט מקביל',regular: 'רגיל', mb: 'משנה ברורה', sa: 'שולחן ערוך', gemara: 'דף גמרא' }[t] + '. התוכן לא השתנה.'); if (app.prefs.view === 'write') setView('split') },
    restoreOrphan: F.restoreOrphan, dropOrphan: F.dropOrphan,
  }
  app.file = { save: F.save, saveAs: F.saveAs, open: F.open, newDoc: F.newDoc, openSample: openExamples, snapshot: F.snapshot, exportAs: F.exportAs, openVersion: F.openVersion, openDraft: F.openDraft, downloadDraft: F.downloadDraft, openText: F.openText }

  // מקשים גלובליים (כשהמיקוד מחוץ לעורך)
  document.addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('.ProseMirror, input, textarea, select, .dlg')) return
    if (document.querySelector('.docx-preview[open]')) return
    if (handleKey(app.view, e)) e.preventDefault()
  })
  app.on('orphans', added => {
    if (!added || !added.length) return
    toast(`נמחק טקסט שהיו בו ${added.length} ביאורים – הם נשמרו לטיפול`, [{ label: 'ביטול המחיקה', run: () => runCommand('undo') }, { label: 'הצגה', run: () => app.ui.orphans() }], 8000)
  })
  // שמירת טיוטה ביציאה
  const flush = F.preservePendingEdits
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush() })
  window.addEventListener('pagehide', flush)
  window.addEventListener('beforeunload', e => { flush() })
  // גרירת קובץ לחלון
  document.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault() })
  document.addEventListener('drop', async e => {
    const f = e.dataTransfer && e.dataTransfer.files[0]
    if (!f || !/\.(ktav|json|txt|md|html?|docx)$/i.test(f.name)) return
    e.preventDefault()
    F.openFile(f)
  })

  installLineBox(app)
  installTypography(app)
  applyLayout()
  loadInitial(prevRun)
}

async function loadInitial(prevRun) {
  const ids = app.prefs.openTabs || []
  let restored = 0
  for (const id of ids) {
    try {
      const d = await F.latestDraft(id)
      if (!d) continue
      const p = parseFile(d.json)
      app.tabs.push(F.makeTab(p.doc, p.meta, { docId: id, orphans: p.orphans, fileName: d.fileName, dirty: d.dirtyFile }))
      restored++
    } catch (e) { console.warn('draft restore failed', id, e); store.available = store.available && !(e && e.name === 'InvalidStateError') }
  }
  if (!app.tabs.length) {
    const {newDocMeta}=await import('./model.js')
    const t=F.makeTab(F.emptyDoc(),newDocMeta())
    app.tabs.push(t)
    F.saveDraft(t)
  }
  // בפתיחת התוכנה: חיבור חדש וריק פעיל (החיבורים הקודמים נשארים בלשוניות). חיבור ריק קיים משמש שוב.
  let fresh = null
  if (app.prefs.startNew !== false && restored) {
    fresh = app.tabs.find(t => !t.fileName && !t.handle && ['', 'חיבור חדש'].includes(t.state.doc.textContent.trim()))
    if (!fresh) {
      const {newDocMeta}=await import('./model.js')
      fresh=F.makeTab(F.emptyDoc(),newDocMeta());app.tabs.push(fresh);F.saveDraft(fresh)
    }
  }
  const active = fresh || app.tabs.find(t => t.docId === app.prefs.activeTab) || app.tabs[0]
  F.switchTab(active)
  app.prefs.openTabs = app.tabs.map(t => t.docId); app.savePrefs()
  if (prevRun && restored) toast('התוכנה לא נסגרה כראוי בפעם הקודמת – שוחזרו ' + restored + ' חיבורים מהטיוטה האוטומטית.', [{ label: 'גרסאות', run: () => versionsDialog() }], 9000)
  try { await store.allDrafts(); store.available = true } catch (e) { store.available = false }
  app.emit('saved')
  if (app.prefs.view === 'notes') desk.show()
  else { if (app.prefs.view !== 'write') app.pv.run(); app.view.focus() }
  setInterval(() => { const m = +app.prefs.autosaveMin; if (m > 0 && Date.now() - (app._lastAuto || 0) >= m * 60000 - 500) { app._lastAuto = Date.now(); F.autoSaveAll() } }, 30000)
  app._lastAuto = Date.now()
  if(!restored||fresh){const v=app.view;v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.atEnd(v.state.doc)))}
  app.ready = true
}

function applyTheme() {
  document.body.classList.remove('theme-dark', 'theme-sepia')
  if (app.prefs.theme === 'dark') document.body.classList.add('theme-dark')
  if (app.prefs.theme === 'sepia') document.body.classList.add('theme-sepia')
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot)
else boot()
