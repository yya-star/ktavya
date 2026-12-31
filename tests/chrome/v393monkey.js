// עריכה אקראית לפי זרע קבוע: מסמך אקראי, בחירות אקראיות (סמן, טווח, תאים, אובייקט, בתוך ביאור, הכול), וכל הפקודות חוץ
// מאלה שמדפיסות, סוגרות, פותחות קבצים או יוצאות מהמסמך – יחד עם הקלדה, מחיקה, הדבקה וביטול. אחרי כל צעד: אין שגיאה
// והמסמך תקין. בסוף: שמירה ופתיחה מחזירות אותו מסמך, וביטול של הכול מחזיר את המקור.
// לריצה אחרת או ארוכה: env של התרחיש ב־run-all.js – SEED (הזרע) ו־STEPS (צעדים לכל מסמך)
const { app } = await import('ky/src/ctx.js')
app.prefs.modules = { leaflet: true }
const { services } = await import('ky/src/ctx/services.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { editorHooks } = await import('ky/src/ctx/editor.js')
const { commands, runCommand } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { example } = await import('ky/src/doc/examples.js')
const { newLeaflet } = await import('ky/src/leaflet/model.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const { openNoteById, closeNote } = await import('ky/src/editor/notes.js')
const { cellSelection } = await import('ky/src/editor/cellselection.js')
const { undo, redo } = await import('prosemirror-history')
const { TextSelection, NodeSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))

let seed = +(window.SEED || 11)
/** @returns {number} */
const rnd = max => {
  seed = (seed * 48271) % 2147483647
  return seed % max
}
const pick = list => list[rnd(list.length)]

// מה שיוצא מהדף: קבצים, הדפסה, חלונות של הדפדפן
window.print = window.alert = () => {}
window.confirm = () => true
window.prompt = window.open = () => null
window.showOpenFilePicker =
  window.showSaveFilePicker =
  window.showDirectoryPicker =
    async () => {
      throw new DOMException('abort', 'AbortError')
    }
const press = HTMLInputElement.prototype.click
HTMLInputElement.prototype.click = function () {
  if (this.type !== 'file') press.call(this)
}
HTMLAnchorElement.prototype.click = function () {}
const SKIP = new RegExp(
  '^(' +
    'close_tab|doc_(next|prev)$|exit_app|print|press$|export_|open$|new$|new_|sample|library|recent_files|restore|backup|versions|merge_docx|' +
    'import_codes|insert_file|compare|combine_docs|save|doc_(password|final|inspect)|template_save|layout_(import_mine|save_mine|maker)|' +
    'full_screen|error_report|plugins|extensions|settings$|tour|whats_new|help|guide_|preflight|snapshot|read_aloud|undo$|' +
    'redo$|palette|style_manager|image_save|autocorrect|user_name|design_default|paste_default|style_set_save)'
)

// ----- תקלות -----
const out = {}
let fails = [],
  at = ''
const fail = what => fails.push(at + ': ' + String(what).slice(0, 200))
const logError = services.logError
services.logError = (e, where) => {
  fail(e?.message || e)
  logError(e, where)
}
window.addEventListener('unhandledrejection', e => {
  if (e.reason?.name !== 'AbortError') fail(e.reason?.message || e.reason)
})

// ----- מסמך אקראי -----
const n = S.nodes,
  M = S.marks
const WORDS = 'המחבר כותב במחברת קטע (לדוגמה) ובשוליים מצרף הערה, קצרה word 123 שָׁלוֹם'.split(' ')
const words = count => Array.from({ length: count }, () => pick(WORDS)).join(' ')
const canvas = document.createElement('canvas')
canvas.width = 60
canvas.height = 40
let systems = [],
  notes = 0
const inline = inNote =>
  Array.from({ length: rnd(4) + 1 }, () => {
    const kind = rnd(12)
    if (!kind && !inNote) return n.note.create({ id: 'mk' + ++notes, sys: pick(systems) }, inline(true))
    if (kind === 1) return n.hard_break.create()
    return S.text(words(rnd(5) + 1) + ' ', kind < 5 ? [pick([M.bold, M.italic, M.underline, M.sup]).create()] : [])
  })
const p = (content = inline()) => n.paragraph.create({ id: newId() }, content)
const list = deep =>
  pick([n.bullet_list, n.ordered_list]).create(
    { id: newId() },
    Array.from({ length: rnd(3) + 1 }, () => n.list_item.create(null, deep || rnd(3) ? [p()] : [p(), list(true)]))
  )
const cell = attrs => n.table_cell.create(attrs, p(rnd(4) ? inline() : []))
const row = (...cells) => n.table_row.create(null, cells)
const table = () =>
  n.table.create(
    null,
    pick([
      () => [row(cell({ colspan: 2 }), cell()), row(cell(), cell(), cell({ rowspan: 2 })), row(cell(), cell())],
      () => [row(cell(), cell()), row(cell(), cell()), row(cell(), cell())],
      () => [row(cell({ rowspan: 2, colspan: 2 }), cell()), row(cell()), row(cell(), cell(), cell())]
    ])()
  )
const BLOCKS = [
  p,
  p,
  p,
  () => p([]),
  () => n.heading.create({ id: newId(), level: rnd(4) + 1 }, S.text(words(3))),
  () => list(false),
  table,
  table,
  () => n.image.create({ id: newId(), src: canvas.toDataURL(), natW: 60, natH: 40, width: 30, caption: 'כיתוב' }),
  () => n.divider.create({ id: newId(), kind: 'line' }),
  () => n.page_break.create({ id: newId() }),
  () => n.section_break.create({ id: newId(), cols: rnd(3) + 1 })
]
const blocks = count => Array.from({ length: count }, () => pick(BLOCKS)())

const OPEN = {
  plain: () => app.file.newDoc('plain'),
  torani: () => {
    const { doc, meta } = example('writing')
    F.addTab(F.makeTab(doc, meta))
  },
  leaflet: () => {
    const { doc, meta } = newLeaflet('sources')
    F.addTab(F.makeTab(doc, meta))
  },
  word: () => {
    const { blob } = exportDOCX(n.doc.create(null, [p(), list(false), p()]), example('writing').meta)
    return F.openWord(new File([blob], 'monkey.docx'))
  }
}

// ----- צעדים -----
let view
const active = () => docState.activeView()
const closeNotes = () => docState.activeInner && closeNote(docState.activeInner)
/** המקומות של כל הצמתים שמתאימים, בלי מה שבתוך ביאור */
const places = test => {
  const found = []
  view.state.doc.descendants((node, pos) => {
    if (test(node)) found.push(pos)
    return node.type.name !== 'note'
  })
  return found
}
const put = selection => view.dispatch(view.state.tr.setSelection(selection))
async function select() {
  const kind = rnd(12)
  closeNotes()
  const doc = view.state.doc
  if (kind === 0) return runCommand('select_all')
  if (kind === 1) {
    const all = places(x => x.type === n.note)
    if (!all.length) return
    openNoteById(doc.nodeAt(pick(all)).attrs.id)
    for (let i = 0; i < 40 && !docState.activeInner?.innerView; i++) await wait(25)
    const inner = docState.activeInner?.innerView
    if (!inner) return
    const size = inner.state.doc.content.size
    inner.dispatch(inner.state.tr.setSelection(TextSelection.create(inner.state.doc, rnd(size + 1), rnd(size + 1))))
    return inner.focus()
  }
  if (kind < 4) {
    const tables = places(x => x.type === n.table)
    if (!tables.length) return
    const start = pick(tables),
      end = start + doc.nodeAt(start).nodeSize
    const cells = places(x => /^table_(cell|header)$/.test(x.type.name)).filter(pos => pos > start && pos < end)
    return put(cellSelection(doc, pick(cells), pick(cells)))
  }
  if (kind < 6) {
    const atoms = places(x => x.isAtom && !x.isText && NodeSelection.isSelectable(x) && x.type !== n.note)
    if (atoms.length) put(NodeSelection.create(doc, pick(atoms)))
    return
  }
  const texts = places(x => x.isTextblock)
  if (!texts.length) return
  const point = () => {
    const pos = pick(texts)
    return doc.resolve(pos + 1 + rnd(doc.nodeAt(pos).content.size + 1))
  }
  const from = point()
  put(TextSelection.between(from, kind < 10 ? from : point()))
}

const setField = field => {
  if (field.type === 'checkbox' || field.type === 'radio') return press.call(field)
  if (field.tagName === 'SELECT') {
    // רשימה ריקה, כמו התחנות בחלון "טאבים" לפני שנקבעה אחת: אין מה לבחור
    const options = [...field.options].filter(x => !x.disabled)
    if (!options.length) return
    field.value = pick(options).value
  } else if (field.type === 'number' || field.type === 'range') {
    const min = Math.ceil(+field.min || 0),
      max = field.max === '' ? min + 20 : Math.min(+field.max, min + 60)
    field.value = min + rnd(Math.max(1, Math.floor(max - min) + 1))
  } else if (field.type === 'color') field.value = '#cc3300'
  else field.value = pick(['טקסט', 'א', '3', ''])
  field.dispatchEvent(new Event('input', { bubbles: true }))
  field.dispatchEvent(new Event('change', { bubbles: true }))
}
/** ממלא ערכים בחלונות שנפתחו, ומאשר או מבטל */
async function answerDialogs() {
  for (let i = 0; i < 8; i++) {
    await wait(25)
    const dlg = [...document.querySelectorAll('.dlg')].at(-1)
    if (!dlg) return
    for (const field of dlg.querySelectorAll('input:not([type=file],[type=date]),select,textarea'))
      if (!rnd(3) && field.isConnected && !field.disabled && field.getClientRects().length) setField(field)
    const ok = dlg.isConnected && rnd(4) && dlg.querySelector('.dlg-foot .btn.pri')
    if (ok) {
      ok.click()
      await wait(60)
    }
    if (dlg.isConnected) dlg.querySelector('.dlg-x')?.click()
  }
}
async function command(ids) {
  const id = pick(ids)
  at += ' ' + id
  runCommand(id)
  await answerDialogs()
  for (const x of document.querySelectorAll('.menu,.float-panel')) x.remove()
}
const keyDown = (key, options = {}) => {
  at += ' ' + key
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })
  active().someProp('handleKeyDown', f => f(active(), event))
}
function type() {
  at += ' הקלדה'
  for (const ch of pick(['א', ' ', '. ', '(', '"', '- ', '1. ', 'שלום ', '...', '--'])) {
    const v = active(),
      { from, to, $from } = v.state.selection
    if (v.someProp('handleTextInput', f => f(v, from, to, ch))) continue
    const { tr } = v.state
    v.dispatch($from.parent.inlineContent ? tr.insertText(ch) : tr.replaceSelectionWith(p([S.text(ch)])))
  }
}
let copied = '<p>הדבקה <b>מודגש</b></p><p>שורה</p>'
function clipboard() {
  const v = active()
  at += ' הדבקה'
  if (rnd(2)) copied = v.serializeForClipboard(v.state.selection.content()).dom.innerHTML || copied
  v.pasteHTML(pick([copied, '<table><tr><td colspan="2">א</td></tr><tr><td>ב</td><td>ג</td></tr></table>']))
}
function back() {
  at += ' ביטול'
  const count = rnd(4) + 1
  for (let i = 0; i < count; i++) undo(view.state, view.dispatch)
  if (rnd(2)) for (let i = 0; i < count; i++) redo(view.state, view.dispatch)
}
const step = ids =>
  pick([
    ...Array(10).fill(() => command(ids)),
    ...Array(3).fill(type),
    () => keyDown('Enter'),
    () => keyDown(pick(['Backspace', 'Delete'])),
    () => keyDown('Tab', { shiftKey: !!rnd(2) }),
    clipboard,
    clipboard,
    back
  ])()

// מה שהתוכנה מחשבת בעצמה, מחוץ לביטול
const COMPUTED = new Set(['wl', 'cache', 'n'])
const written = doc => JSON.stringify(doc.toJSON(), (key, value) => (COMPUTED.has(key) ? undefined : value))
const settings = () => JSON.stringify(app.meta)

async function run(kind, { track = false } = {}) {
  await OPEN[kind]()
  await wait(700)
  view = app.view
  fails = []
  systems = kind === 'word' ? ['foot'] : app.meta.systems.map(s => s.id)
  if (track) app.meta.settings.track = true
  app.metaChanged()
  const old = view.state.doc,
    keep = kind === 'word' || kind === 'leaflet'
  view.dispatch(
    keep
      ? view.state.tr.insert(old.content.size, blocks(6))
      : view.state.tr.replaceWith(0, old.content.size, [...blocks(9), p()])
  )
  app.tab.state = editorHooks.makeState(view.state.doc, [], app.meta) // בלי היסטוריה
  view.updateState(app.tab.state)
  await wait(400)
  const tab = app.tab,
    first = written(view.state.doc),
    firstSettings = settings(),
    ids = [...commands.values()].map(c => c.id).filter(id => !SKIP.test(id) && (kind === 'leaflet' || !/^ly_/.test(id)))
  const steps = +(window.STEPS || 45)
  for (let i = 0; i < steps && fails.length < 5; i++) {
    at = String(i)
    try {
      if (rnd(3)) await select()
      await step(ids)
      view.state.doc.check()
      if (view.state.selection.$from.doc !== view.state.doc) fail('הבחירה אינה של המסמך')
    } catch (e) {
      fail(e.message)
    }
    if (app.tab !== tab) {
      fail('עבר למסמך אחר')
      break
    }
    if (rnd(12) === 0) await wait(500)
  }
  at = 'סוף'
  await answerDialogs()
  closeNotes()
  await wait(500)
  try {
    const parsed = ST.parseFile(JSON.stringify(ST.serializeTab(tab, view.state)))
    if (!parsed.doc.eq(view.state.doc)) fail('השמירה שינתה את המסמך')
    if (kind === 'word') await writeWordDocx(view.state.doc, app.meta, tab.wordPkg)
    while (undo(view.state)) undo(view.state, view.dispatch)
    await wait(200)
    if (written(view.state.doc) !== first) fail('ביטול הכול לא החזיר את המסמך')
    if (settings() !== firstSettings) fail('ביטול הכול לא החזיר את ההגדרות')
  } catch (e) {
    fail(e.message)
  }
  out[kind + (track ? ' במעקב' : '')] = fails
}

await run('plain')
await run('plain', { track: true })
await run('torani', { track: true })
await run('word')
await run('leaflet')
return out
