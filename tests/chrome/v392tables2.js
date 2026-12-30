// טבלאות – מידות: התאמה לתוכן, לרוחב הדף ורוחב קבוע, רוחב עמודה וגובה שורה מספריים, גרירת קו שורה, פיזור, גובה מדויק,
// מעבר עמוד בתוך שורה. העורך, מנוע השורות והמנוע הקודם, קובץ רושם, HTML ו־docx הלוך וחזור
const { app } = await import('ky/src/ctx.js')
const { commands, runCommand } = await import('ky/src/commands.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { cellSelection } = await import('ky/src/editor/cellselection.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const { exportDOCX, exportHTML } = await import('ky/src/io/export.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const CM = 96 / 2.54
const N = schema.nodes
const P = t => N.paragraph.create({ id: newId() }, t ? schema.text(t) : null)
const cell = (t, a, head) => N[head ? 'table_header' : 'table_cell'].create(a, P(t))
const row = (...cells) => N.table_row.create(null, cells)
const near = (a, b, by = 2) => Math.abs(a - b) <= by
const o = {}

let v
const open = async (...blocks) => {
  addTab(makeTab(N.doc.create(null, blocks), newDocMeta('טבלאות')))
  v = app.view
  await wait(400)
}
const table = () => {
  let found = null
  v.state.doc.forEach((n, pos) => n.type.name === 'table' && (found ??= { n, pos }))
  return found
}
const caret = (r, c) => {
  let pos = table().pos + 1
  for (let i = 0; i < r; i++) pos += table().n.child(i).nodeSize
  pos += 1
  for (let i = 0; i < c; i++) pos += table().n.child(r).child(i).nodeSize
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos + 2)))
  return pos
}
const pick = (a, b) => {
  const [from, to] = [caret(...a), caret(...b)]
  v.dispatch(v.state.tr.setSelection(cellSelection(v.state.doc, from, to)))
}
const dom = () => v.dom.querySelector('table')
const lines = () => [...dom().rows].filter(r => !r.classList.contains('pw-w'))
const widths = () => [...lines()[0].cells].map(c => c.offsetWidth)
const colwidths = () =>
  table()
    .n.child(0)
    .content.content.map(c => c.attrs.colwidth?.[0] ?? null)
const grid = () =>
  N.table.create(null, [
    row(cell('א'), cell('מילה ארוכה יותר'), cell('ג')),
    row(cell('ד'), cell('ה'), cell('ו')),
    row(cell('ז'), cell('ח'), cell('ט'))
  ])
// הערך נכתב בתיבה שבסרגל, כמו משתמש
const box = (key, value) => {
  if (!document.querySelector('.ribbon [data-table-size]')) document.querySelector('.va-table-layout').click()
  const input = document.querySelector(`.ribbon [data-table-size=${key}]`)
  input.focus()
  input.value = String(value)
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

// ---------- התאמת הרוחב ----------
await open(P('לפני'), grid(), P('אחרי'))
caret(0, 0)
await wait(100)
document.querySelector('.va-table-layout').click()
await wait(200)
o.panel = [...document.querySelectorAll('.ribbon .rgroup')].map(g => g.dataset.g)
const full = dom().offsetWidth
runCommand('table_fit_contents')
await wait(50)
o.contents = {
  fit: table().n.attrs.fit,
  narrow: dom().offsetWidth < full / 2,
  longer: widths()[1] > widths()[0] * 2
}
// בזמן ההקלדה העמודה גדלה
const was = widths()[0]
v.dispatch(v.state.tr.insertText('עוד כמה מילים '))
o.growsWithText = widths()[0] > was + 30
runCommand('table_fit_fixed')
await wait(50)
o.fixed = { fit: table().n.attrs.fit, same: near(widths()[0], colwidths()[0]), set: colwidths().every(w => w > 0) }
const share = widths()[0] / widths()[2]
runCommand('table_fit_window')
await wait(50)
o.window = {
  fit: table().n.attrs.fit,
  full: near(dom().offsetWidth, full),
  ratio: near(widths()[0] / widths()[2], share, 0.2)
}
o.active = ['contents', 'window', 'fixed'].map(k => commands.get('table_fit_' + k).active(v.state))

// ---------- רוחב וגובה מספריים, בתיבות של הסרגל ----------
caret(1, 1)
await wait(50)
box('width', 3)
await wait(50)
o.width = { shown: near(widths()[1], 3 * CM), fit: table().n.attrs.fit }
pick([1, 0], [2, 0])
await wait(50)
box('height', 1.9)
await wait(50)
o.height = {
  attrs: table().n.content.content.map(r => r.attrs.height),
  shown: lines().map(r => near(r.offsetHeight, 1.9 * CM))
}
await wait(50)
o.boxes = [...document.querySelectorAll('.ribbon [data-table-size]')].map(i => i.value)
runCommand('undo')
o.heightUndo = table().n.content.content.map(r => r.attrs.height)
runCommand('redo')
pick([1, 0], [2, 0])
await wait(50)
box('height', 0)
o.heightOff = table().n.content.content.map(r => r.attrs.height)

// ---------- פיזור: רק מה שנבחר, או הכול ----------
pick([0, 0], [0, 1])
const total = colwidths().reduce((a, b) => a + b, 0)
runCommand('table_even')
await wait(50)
o.evenPart = [near(colwidths()[0], colwidths()[1]), !near(colwidths()[1], colwidths()[2], 5)]
caret(0, 0)
await wait(50)
runCommand('table_even')
o.evenAll = [
  near(Math.max(...colwidths()), Math.min(...colwidths())),
  near(
    colwidths().reduce((a, b) => a + b, 0),
    total
  )
]
box('height', 2)
await wait(50)
runCommand('table_even_rows')
await wait(50)
o.evenRows = near(Math.max(...lines().map(r => r.offsetHeight)), Math.min(...lines().map(r => r.offsetHeight)))

// ---------- גרירת הקו שמתחת לשורה ----------
await open(P('לפני'), grid(), P('אחרי'))
const second = lines()[1].cells[0],
  edge = second.getBoundingClientRect(),
  high = second.offsetHeight
const mouse = (type, y, at = second) =>
  at.dispatchEvent(
    new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: edge.left + 20, clientY: y })
  )
mouse('mousemove', edge.bottom - 1)
o.rowCursor = v.dom.classList.contains('row-resize-hover')
mouse('mousedown', edge.bottom - 1)
o.rowGuide = !!document.querySelector('.row-resize-guide')
mouse('mousemove', edge.bottom + 39, document)
mouse('mouseup', edge.bottom + 39, document)
await wait(80)
o.dragged = [near(lines()[1].offsetHeight, high + 40, 3), table().n.child(0).attrs.height]

// ---------- גובה מדויק: טקסט ארוך לא מגדיל את השורה ----------
const long = 'מילים ארוכות שנמשכות על פני כמה וכמה שורות בתוך התא הזה. '.repeat(4)
const sized = N.table.create({ align: 'center' }, [
  N.table_row.create({ height: 10, rule: 'exact' }, [cell(long, { colwidth: [150] }), cell('א', { colwidth: [150] })]),
  N.table_row.create({ height: 20 }, [cell('ב', { colwidth: [150] }), cell('ג', { colwidth: [150] })]),
  N.table_row.create({ height: 5, split: true }, [cell(long, { colwidth: [150] }), cell('ד', { colwidth: [150] })])
])
const contents = N.table.create({ fit: 'contents' }, [
  row(cell('קצר'), cell('תא ארוך יותר מהקודם')),
  row(cell('א'), cell('ב'))
])
await open(P('לפני'), sized, P('בין'), contents, P('אחרי'))
const mm = px => Math.round((px * 25.4) / 96)
const rowsMm = root =>
  [...root.querySelectorAll('table')[0].rows].map(r => mm(r.getBoundingClientRect().height / zoom(root)))
const zoom = root => {
  const t = root.querySelector('table')
  return t.getBoundingClientRect().width / t.offsetWidth
}
o.exact = rowsMm(v.dom).slice(0, 2)
o.grows = rowsMm(v.dom)[2] > 15
o.exactClips = getComputedStyle(lines()[0].cells[0]).overflowY

// ---------- אותן מידות בעמודי הספר: מנוע השורות והמנוע הקודם ----------
const measure = document.createElement('div'),
  out = document.createElement('div')
measure.style.cssText = 'position:absolute;left:-30000px;top:0'
out.style.cssText = 'position:absolute;left:0;top:0;z-index:-1'
document.body.append(measure, out)
const engineWas = app.prefs.layoutEngine
const render = async (engine, doc, meta = example('writing').meta) => {
  app.prefs.layoutEngine = engine
  const r = await layoutDocument(doc, meta, measure, out, {})
  return { engine: r.engine, pages: r.pages, root: out }
}
for (const engine of ['lines', 'book']) {
  const { pages } = await render(engine, v.state.doc)
  const [first, second] = pages.flatMap(p => [...p.querySelectorAll('table')])
  o['page_' + engine] = {
    rows: [...first.rows].slice(0, 2).map(r => mm(r.getBoundingClientRect().height)),
    widths: [...first.rows[0].cells].map(c => near(c.getBoundingClientRect().width, 150)),
    centered: near(
      first.getBoundingClientRect().left - first.parentElement.getBoundingClientRect().left,
      first.parentElement.getBoundingClientRect().right - first.getBoundingClientRect().right,
      3
    ),
    contents: second.getBoundingClientRect().width < first.parentElement.getBoundingClientRect().width / 2
  }
}

// טבלה לפי תוכן שנחתכת בין עמודים: אותן עמודות בכל חלק
const many = N.table.create({ fit: 'contents' }, [
  row(cell('מספר', null, true), cell('פירוט', null, true)),
  ...Array.from({ length: 70 }, (_, i) => row(cell(String(i)), cell(i === 60 ? 'שורה ארוכה מכל השורות האחרות' : 'קצר')))
])
for (const engine of ['lines', 'book']) {
  const { pages } = await render(engine, N.doc.create(null, [P('לפני'), many, P('אחרי')]))
  const parts = pages.flatMap(p => [...p.querySelectorAll('table')])
  const wide = parts.map(t => Math.round(t.rows[0].cells[1].getBoundingClientRect().width))
  o['cut_' + engine] = {
    parts: parts.length > 1,
    same: Math.max(...wide) - Math.min(...wide) <= 2,
    heads: parts.every(t => t.rows[0].cells[0].tagName === 'TH'),
    rows: parts.reduce((sum, t) => sum + t.rows.length, 0) - parts.length + 1
  }
}

// ---------- מעבר עמוד בתוך שורה: בלי הסימון השורה עוברת שלמה ----------
const tall = split =>
  N.doc.create(null, [
    N.table.create(
      null,
      Array.from({ length: 5 }, () => N.table_row.create({ split }, [cell(long.repeat(3)), cell('צד')]))
    ),
    P('אחרי')
  ])
const cutRows = async split => {
  const { pages } = await render('lines', tall(split)),
    text = pages.map(p => [...p.querySelectorAll('tr')].map(r => r.cells[0].textContent.length))
  const whole = Math.max(...text.flat())
  return {
    pages: pages.length,
    broken: text.flat().filter(n => n < whole - 5).length > 0,
    all: text.flat().reduce((a, b) => a + b, 0) === long.repeat(3).length * 5
  }
}
o.keepRows = await cutRows(false)
o.breakRows = await cutRows(true)
app.prefs.layoutEngine = engineWas
measure.remove()
out.remove()

// ---------- קובץ רושם: נשמר ונפתח; טבלה בלי מידות נשארת בלי שדות חדשים ----------
const attrsOf = doc => {
  const list = []
  doc.descendants(n => {
    if (n.type.name === 'table') list.push([n.attrs.fit, n.attrs.align])
    if (n.type.name === 'table_row') list.push([n.attrs.height, n.attrs.rule, n.attrs.split])
    return n.type.name !== 'paragraph'
  })
  return list
}
const saved = parseFile(JSON.stringify(serializeTab(app.tab)))
o.reopened = saved.doc.eq(v.state.doc) && !saved.copyOnly
o.attrs = attrsOf(saved.doc)
const old = serializeTab(makeTab(N.doc.create(null, [grid()]), newDocMeta('ישן'))).doc.content[0]
o.slim = [Object.keys(old.attrs || {}), 'attrs' in old.content[0]]

// ---------- Word ----------
const wordXml = async bytes => new TextDecoder().decode(await zipParts(bytes.buffer)('word/document.xml', true))
const toDocx = async doc => new Uint8Array(await exportDOCX(doc, app.meta, {}).blob.arrayBuffer())
const bytes = await toDocx(v.state.doc),
  xml = await wordXml(bytes)
o.xml = {
  heights: xml.match(/<w:trHeight [^>]*>/g),
  cantSplit: (xml.match(/<w:cantSplit\/>/g) || []).length,
  layout: xml.match(/<w:tblLayout [^>]*>/g),
  width: xml.match(/<w:tblW [^>]*>/g)
}
const back = (await readDocx(bytes.buffer)).doc
o.docxAttrs = JSON.stringify(attrsOf(back)) === JSON.stringify(attrsOf(v.state.doc)) ? 'same' : attrsOf(back)
const colsOf = doc => {
  const list = []
  doc.descendants(n => {
    if (n.type.name === 'table') list.push(n.firstChild.content.content.map(c => c.attrs.colwidth))
  })
  return list
}
o.docxWidths = colsOf(back)
// לרוחב הדף ובלי מידות
const windowed = N.table.create({ fit: 'window' }, [
  row(cell('א', { colwidth: [100] }), cell('ב', { colwidth: [300] }))
])
const again = (await readDocx((await toDocx(N.doc.create(null, [windowed, P('בין'), grid(), P('סוף')]))).buffer)).doc
o.docxWindow = [attrsOf(again).filter(a => a.length === 2), colsOf(again)]
// תאים ממוזגים לגובה חוזרים ממוזגים
const mergedTable = N.table.create(null, [
  row(cell('גבוה', { rowspan: 2 }), cell('ב')),
  row(cell('ג')),
  row(cell('רחב', { colspan: 2 }))
])
const mergedBack = (await readDocx((await toDocx(N.doc.create(null, [mergedTable, P('סוף')]))).buffer)).doc
o.docxMerged = mergedBack.firstChild.content.content.map(r =>
  r.content.content.map(c => `${c.textContent} ${c.attrs.colspan}×${c.attrs.rowspan}`)
)

// ---------- HTML והעתקה ----------
const html = new DOMParser().parseFromString(await exportHTML(v.state.doc, app.meta), 'text/html')
o.html = [...html.querySelectorAll('table')].map(t => t.style.cssText)
o.htmlRow = html.querySelectorAll('tr')[1].style.height
const { dom: clip } = v.serializeForClipboard(v.state.doc.slice(table().pos, table().pos + table().n.nodeSize))
const { DOMParser: Reader } = await import('prosemirror-model')
const pasted = Reader.fromSchema(schema).parse(clip)
o.pasted = JSON.stringify(attrsOf(pasted)) === JSON.stringify(attrsOf(N.doc.create(null, [table().n])))
return o
