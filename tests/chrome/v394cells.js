// רשימות בתוך תא של טבלה בחיבור רושם: הכפתורים, המקשים, רמות, ערך מספור והמשך בין תאים; שמירה, העתקה, Word וחזרה,
// HTML וטקסט; והמראה בעורך ובשלושת מנועי העימוד, גם בשורה שנחתכת בין עמודים
const { app } = await import('ky/src/ctx.js')
const C = await import('ky/src/commands.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { undo } = await import('prosemirror-history')
const { TextSelection } = await import('prosemirror-state')
const { cellSelection } = await import('ky/src/editor/cellselection.js')
const { dispatchPaste } = await import('ky/src/editor/clipread.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { exportRTF } = await import('ky/src/io/export/rtf.js')
const { exportText, exportHTML } = await import('ky/src/io/export/text.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { resolveLists } = await import('ky/src/doc/listlabels.js')
const { MULTILEVEL, kindLevel } = await import('ky/src/doc/listformat.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
await app.file.newDoc('plain')
await w(300)
const N = S.nodes
const p = (t, attrs) => N.paragraph.create({ id: newId(), ...attrs }, t ? S.text(t) : null),
  cell = (...texts) =>
    N.table_cell.create(
      null,
      texts.map(t => (typeof t === 'string' ? p(t) : t))
    ),
  row = (...cells) => N.table_row.create(null, cells),
  table = (...rows) => N.table.create({ id: newId() }, rows)
const set = (...nodes) => {
  const { view } = app
  view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, nodes))
}
const at = text => {
  let pos = null
  app.view.state.doc.descendants((n, q) => {
    if (n.isTextblock && n.textContent.startsWith(text)) pos ??= q + 1
  })
  return pos
}
const closeHistory = tr => tr.setMeta('closeHistory$', true)
const pick = (a, b, end = false) => {
  const { doc } = app.view.state,
    size = pos => doc.resolve(pos).parent.content.size
  const from = at(a) + (end ? size(at(a)) : 0),
    to = b ? at(b) + size(at(b)) : from
  app.view.dispatch(closeHistory(app.view.state.tr.setSelection(TextSelection.create(doc, from, to))))
}
// כל השורות: בתא – התווית של הפריט, מחוץ לטבלה – של הרשימה הרגילה. קו מפריד בין תאים
const rowsOf = doc => {
  const { items } = resolveLists(doc),
    out = []
  let last = null
  doc.descendants((n, q, parent) => {
    if (!n.isTextblock) return
    const inCell = /^table_/.test(parent.type.name),
      li = items.find(i => i.pos === q - 1)
    if (inCell && last && parent !== last) out.push('–')
    last = inCell ? parent : null
    const label = inCell
      ? n.attrs.li && '  '.repeat(n.attrs.li.level) + n.attrs.li.label
      : li && '  '.repeat(li.list.depth) + li.label
    out.push((label ? label + ' ' : '| ') + n.textContent)
  })
  return out
}
const rows = () => rowsOf(app.view.state.doc)
const back = () => {
  undo(app.view.state, app.view.dispatch)
  return rows()
}
const lastToast = () => {
  const t = [...document.querySelectorAll('.toast')].at(-1)
  return t?.firstChild?.textContent || t?.textContent
}
const key = (name, more = {}) =>
  app.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more }))
const type = text => {
  const { from, to } = app.view.state.selection
  if (!app.view.someProp('handleTextInput', f => f(app.view, from, to, text)))
    app.view.dispatch(app.view.state.tr.insertText(text, from, to))
}
const four = () =>
  set(
    p('לפני'),
    table(row(cell('אחד', 'שניים', 'שלושה'), cell('ארבעה', 'חמישה')), row(cell('שישה'), cell('שבעה'))),
    p('אחרי')
  )
const cells = (a, b) => {
  const { doc } = app.view.state
  app.view.dispatch(app.view.state.tr.setSelection(cellSelection(doc, at(a) - 2, at(b) - 2)))
}

// ---- הכפתורים ----
four()
pick('אחד', 'שלושה')
o.applied = [C.runCommand('list_num'), rows()]
o.kept = app.view.state.selection.$from.parent.textContent + '–' + app.view.state.selection.$to.parent.textContent
o.undoOnce = back()
C.runCommand('list_num')
pick('ארבעה', 'חמישה')
C.runCommand('list_num')
o.perCell = rows()
pick('שניים')
C.runCommand('list_num')
o.offInMiddle = rows()
C.runCommand('list_num')
o.joinsBack = rows()
C.runCommand('list_none')
C.runCommand('list_bullet')
o.bulletBetween = rows()
pick('אחד', 'שלושה')
C.runCommand('list_bullet')
o.allBullets = rows()
C.runCommand('list_bullet')
o.bulletsOff = rows()
pick('אחד')
C.runCommand('list_heb')
o.around = C.listAround?.(app.view.state.selection.$from) ?? null

// ---- עמודה של תאים: מספור רציף, כמו ב־Word ----
four()
cells('אחד', 'שישה')
C.runCommand('list_num')
o.column = rows()
pick('שישה', null, true)
C.runCommand('list_restart')
o.columnRestart = [rows(), C.runCommand('list_restart'), rows()]
pick('שישה')
C.setListValue(9)
o.value = [rows(), back()]
pick('אחד')
o.nothingBefore = [C.runCommand('list_continue'), lastToast()]
pick('חמישה')
o.notList = [C.setListValue(3), lastToast()]
// תבנית חדשה בסמן בלי סימון חלה על כל הרצף, גם בתא הבא
pick('שניים')
C.applyFormat({ spec: kindLevel('heb-parens', 0) })
o.chain = rows()

// שורה חדשה ממשיכה את העמודה הממוספרת: Tab בתא האחרון, ושורה באמצע
set(p('לפני'), table(row(cell('סעיף'), cell('אחד')), row(cell('סעיף ב'), cell('שניים'))), p(''))
cells('סעיף', 'סעיף ב')
C.runCommand('list_num')
pick('שניים')
key('Tab')
type('סעיף ג')
o.newRow = rows()
pick('סעיף')
C.runCommand('table_row')
o.middleRow = [rows(), back()]
// העברת שורות לא מנתקת את המספור, וטבלה אחרת מתחילה מחדש
pick('סעיף ג')
C.runCommand('table_move_up')
C.runCommand('table_move_up')
o.moved = rows()
{
  const { doc } = app.view.state
  app.view.dispatch(app.view.state.tr.insert(doc.content.size, doc.child(1)))
}
o.twoTables = rows().filter(r => /סעיף/.test(r))

// ---- רמות, מספור משפטי וכניסות ----
four()
pick('אחד', 'שלושה')
C.applyFormat({ levels: MULTILEVEL[0].levels })
pick('שניים', 'שלושה')
C.runCommand('list_sink')
pick('שלושה')
C.runCommand('list_sink')
o.legal = rows()
o.current = (({ level, label, value, ruled }) => ({ level, label, value, ruled }))(C.currentList())
C.runCommand('list_lift')
C.applyFormat({ spec: kindLevel('alpha-paren', 0) })
o.oneLevel = rows()
C.setListIndent({ ind: { start: 1000, hang: 600 }, suff: 'space' })
o.indent = [rows(), app.view.state.doc.child(1).child(0).child(0).child(2).attrs.li.levels[1]]
four()
pick('אחד', 'שלושה')
C.runCommand('list_num')
pick('שניים')
C.runCommand('list_sink')
C.applyFormat({ spec: { fmt: 'hebrew1', text: 'סעיף %1:', color: '#aa0000', size: 14 } })
o.special = [rows(), app.view.state.doc.child(1).child(0).child(0).child(1).attrs.li.levels]
C.runCommand('list_lift')
C.runCommand('list_lift')
o.liftOut = rows()

// ---- מקשים ----
four()
pick('אחד')
C.runCommand('list_num')
pick('אחד', null, true)
key('Enter')
type('חדש')
o.enter = rows()
key('Enter')
key('Enter')
o.enterEmpty = rows()
pick('חדש')
key('Backspace')
o.backspace = rows()
pick('שניים')
C.runCommand('list_num')
C.setListValue(5)
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, at('שניים') + 2)))
key('Enter')
o.split = rows()
key('Tab')
o.tabMoves = app.view.state.selection.$from.parent.textContent
// הקלדה של "1." ורווח בתחילת פסקה
pick('שבעה')
for (const c of 'ב. ') type(c)
o.typed = [rows().at(-2), back().at(-2)]

// ---- הדבקה: מהגוף לתא, מתא לתא ומתא לגוף ----
const copy = () => {
  const clipboardData = new DataTransfer()
  app.view.dom.dispatchEvent(new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }))
  return { html: clipboardData.getData('text/html'), text: clipboardData.getData('text/plain') }
}
try {
  set(p('רגיל'), p('פריט א'), p('פריט ב'), p('פריט ג'), table(row(cell(''), cell('יעד'))), p(''))
} catch (e) {
  o.stack = e.stack.replace(/data:[^,]*,[^:]*/g, '').slice(0, 1500)
  return o
}
pick('פריט א', 'פריט ג')
C.runCommand('list_num')
pick('פריט ב')
C.runCommand('list_sink')
C.applyFormat({ spec: kindLevel('heb-paren', 0) })
pick('פריט א', 'פריט ג')
let clip = copy()
const emptyCell = () => {
  let pos = null
  app.view.state.doc.descendants((n, q, parent) => {
    if (n.isTextblock && !n.content.size && /^table_/.test(parent.type.name)) pos ??= q + 1
  })
  return pos
}
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, emptyCell())))
dispatchPaste(app.view, clip)
o.pasteIn = rows()
{
  const { doc } = app.view.state,
    first = doc
      .child(doc.childCount - 2)
      .child(0)
      .child(0)
  let pos = null
  doc.descendants((n, q) => {
    if (n === first) pos = q
  })
  app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(doc, pos + 2, pos + first.nodeSize - 2)))
  clip = copy()
  app.view.dispatch(app.view.state.tr.setSelection(TextSelection.atEnd(app.view.state.doc)))
  dispatchPaste(app.view, clip)
}
o.pasteOut = rows()
// כמה פריטים מתוך תא אל תוך פסקה בתא אחר
pick('יעד', null, true)
dispatchPaste(app.view, clip)
o.pasteAcross = rows().slice(7)
o.pasteOutTypes = app.view.state.doc.children.map(n => n.type.name)

// ---- שמירה, Word, HTML, RTF וטקסט ----
const rich = () => {
  set(
    p('לפני'),
    table(
      row(cell('אחד', 'שניים', 'שלושה', 'ביניים', 'ארבעה'), cell('חמישה', 'שישה')),
      row(cell('שבעה'), cell('שמונה', 'תשעה', 'עשרה'))
    ),
    p('אחרי')
  )
  cells('אחד', 'שבעה')
  C.runCommand('list_num')
  pick('שניים', 'שלושה')
  C.runCommand('list_sink')
  C.applyFormat({ spec: kindLevel('heb-paren', 0) })
  pick('ביניים')
  C.runCommand('list_none')
  pick('חמישה', 'שישה')
  C.applyFormat({ spec: { fmt: 'bullet', text: '➢', color: '#1155aa' } })
  pick('שמונה', 'עשרה')
  C.applyFormat({ levels: MULTILEVEL[3].levels })
  pick('תשעה')
  C.runCommand('list_sink')
  pick('שמונה')
  C.setListValue(4)
}
rich()
o.whole = rows()
{
  const saved = ST.parseFile(JSON.stringify(ST.serializeTab(app.tab, app.view.state)))
  o.saved = [saved.doc.eq(app.view.state.doc), !!saved.copyOnly]
}
{
  const { blob, warnings } = exportDOCX(app.view.state.doc, app.meta),
    buffer = await blob.arrayBuffer(),
    read = zipParts(buffer),
    part = async name => new TextDecoder().decode(await read(name, true))
  const xml = await part('word/document.xml'),
    numbering = await part('word/numbering.xml')
  o.docxNums = xml.match(/<w:numPr>.*?<\/w:numPr>/g).map(x => x.match(/\d+/g).join(':'))
  o.docxStarts = numbering.match(/<w:num .*?<\/w:num>/g).map(x => x.match(/"(\d+)"/g).join(' '))
  const again = await readDocx(buffer)
  o.docxBack = JSON.stringify(rowsOf(again.doc)) === JSON.stringify(rows()) ? 'אותן שורות' : rowsOf(again.doc)
  const items = d => {
    const out = []
    d.descendants(n => {
      if (n.attrs.li)
        out.push(JSON.stringify(n.attrs.li, n.attrs.li.levels ? undefined : Object.keys(n.attrs.li).sort()))
    })
    return out
  }
  const before = items(app.view.state.doc),
    after = items(again.doc)
  // המשך בתוך אותו תא חוזר כהמשך באותה טבלה: אותו מספר
  o.docxItems = before.map((x, i) => (x === after[i] ? 'זהה' : [x, after[i]]))
  o.warnings = warnings || null
}
o.text = exportText(app.view.state.doc, app.meta).split('\n').filter(Boolean)
o.md = exportText(app.view.state.doc, app.meta, true)
  .split('\n')
  .filter(l => l.includes('אחד'))
o.html = [
  ...new DOMParser().parseFromString(exportHTML(app.view.state.doc, app.meta), 'text/html').querySelectorAll('td p')
].map(x => [x.dataset.label ?? '', x.className, x.getAttribute('style') || ''].join('|'))
o.rtf = (exportRTF(app.view.state.doc, app.meta).match(/\\tx\d+/g) || []).length

// ---- טבלה לטקסט ----
{
  const { fold } = await import('ky/src/doc/flatfold.js')
  const all = []
  app.view.state.doc.child(1).forEach(r => r.forEach(c => c.forEach(x => all.push(x))))
  const doc = N.doc.create(null, fold(all))
  doc.check()
  o.folded = rowsOf(doc)
}

// ---- תצוגה: אותו מקום לתווית ולטקסט בעורך ובכל המנועים ----
const looks = root =>
  [...root.querySelectorAll('td p.fl')].map(x => {
    const box = x.getBoundingClientRect(),
      zoom = box.width / x.offsetWidth,
      walk = document.createTreeWalker(x, NodeFilter.SHOW_TEXT),
      range = document.createRange()
    range.selectNodeContents(walk.nextNode())
    const text = range.getClientRects()[0],
      css = getComputedStyle(x, '::before')
    return [
      x.dataset.label,
      Math.round((box.right - text.right) / zoom),
      css.fontWeight,
      css.color === 'rgb(17, 85, 170)' ? 'כחול' : '',
      css.transform === 'none' ? '' : 'הפוך'
    ].join(' ')
  })
await w(200)
o.editor = looks(app.view.dom)
const host = document.createElement('div'),
  out = document.createElement('div')
host.style.cssText = 'position:absolute;left:-30000px;top:0'
out.style.cssText = 'position:absolute;left:0;top:0;z-index:-1'
document.body.append(host, out)
const was = app.prefs.layoutEngine
const draw = async (name, doc) => {
  const meta = JSON.parse(JSON.stringify(app.meta))
  if (name === 'classic') meta.layout.body.engine = 'classic'
  app.prefs.layoutEngine = name === 'lines' ? 'lines' : 'book'
  out.replaceChildren()
  const r = await layoutDocument(doc, meta, host, out, {})
  r.pages.forEach((_, i) => r.draw?.(i))
  await w(50)
  return r
}
for (const name of ['lines', 'book', 'classic']) {
  const r = await draw(name, app.view.state.doc),
    got = looks(out)
  o[name] = [r.engine || name, JSON.stringify(got) === JSON.stringify(o.editor) ? 'כמו בעורך' : got]
}
// תא ארוך שנחתך: התווית פעם אחת, וההמשך באותה הזחה
const text = 'מילים ארוכות שנמשכות על פני כמה וכמה שורות בתוך התא הזה. '.repeat(90)
const li = more => ({ li: { level: 0, kind: 'decimal', ...more } })
const long = N.doc.create(null, [
  table(
    N.table_row.create({ split: true }, [cell(p('ארוך ' + text, li({ label: '1.' })), p('אחריו', li({ label: '2.' })))])
  )
])
{
  const r = await draw('lines', long),
    parts = [...out.querySelectorAll('td p.fl')]
  o.cut = [
    r.engine,
    r.pages.length > 1,
    parts.map(x => x.dataset.label ?? 'המשך').join(' '),
    new Set(parts.map(x => getComputedStyle(x).paddingRight)).size
  ]
}
app.prefs.layoutEngine = was
host.remove()
out.remove()

// ---- ערכים זרים, ופסקה ממוספרת שאינה בתא ----
set(
  table(
    row(
      cell(
        p('זר', { li: { level: 77, levels: [{ fmt: 'x', text: 'א%1', color: 'red;background:url(x)', size: 'a' }] } })
      )
    )
  ),
  p('בחוץ', { li: { level: 0, kind: 'decimal' } })
)
await w(50)
o.dirty = [rows(), app.view.dom.querySelector('td p').getAttribute('style'), app.view.state.doc.lastChild.attrs.li]
// פריט שהועתק אינו חלק מהמברשת, וניקוי עיצוב לא מוריד את המספר
four()
pick('אחד')
C.runCommand('list_num')
pick('אחד', 'אחד')
C.runCommand('clear_format')
o.clearKeeps = rows()[1]
// מעקב אחר שינויים: Enter והחלת רשימה, ואז קבלת הכול
four()

C.runCommand('track_changes')
pick('אחד', 'שלושה')
C.runCommand('list_num')
pick('שניים', null, true)
key('Enter')
type('נוסף')
o.tracked = rows()
C.runCommand('change_accept_all')
o.accepted = rows()
return o
