// עיצוב טבלאות – סגנונות (גלריה, אפשרויות, פסים בכל העמודים ובכל המנועים), גבולות לתאים, מברשת, תשעת המקומות בתא,
// קווי רשת, כיוון, שוליים. קובץ רושם, העתקה, ביטול, והתנהגות במקומות שאין בהם טבלה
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
const { exportHTML } = await import('ky/src/io/export.js')
const { pen } = await import('ky/src/commands/tableborders.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const P = (t, a) => N.paragraph.create({ id: newId(), ...a }, t ? schema.text(t) : null)
const cell = (t, a, head) => N[head ? 'table_header' : 'table_cell'].create(a, P(t))
const row = (...cells) => N.table_row.create(null, cells)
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
const place = (r, c) => {
  let pos = table().pos + 2
  for (let i = 0; i < r; i++) pos += table().n.child(i).nodeSize
  for (let i = 0; i < c; i++) pos += table().n.child(r).child(i).nodeSize
  return pos
}
const caret = (r, c) => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, place(r, c) + 2)))
const pick = (a, b) => v.dispatch(v.state.tr.setSelection(cellSelection(v.state.doc, place(...a), place(...b))))
const lines = () => [...v.dom.querySelector('table').rows].filter(r => !r.classList.contains('pw-w'))
const css = (r, c) => getComputedStyle(lines()[r].cells[c])
const at = (r, c) => table().n.child(r).child(c).attrs
const grid = attrs =>
  N.table.create(
    attrs,
    [0, 1, 2, 3].map(r => row(...[0, 1, 2].map(c => cell('תא ' + r + c))))
  )
const click = async selector => {
  document.querySelector(selector).click()
  await wait(60)
}

// ---------- סגנון מהגלריה שבסרגל, ואפשרויות ----------
await open(P('לפני'), grid(), P('אחרי'))
caret(1, 1)
await wait(100)
o.tabs = [...document.querySelectorAll('.va-context:not([hidden])')].map(b => b.textContent)
await click('.va-context')
o.design = [...document.querySelectorAll('.ribbon .rgroup')].map(g => g.dataset.g)
await click('.ribbon .tl-cell[data-look=light]')
const { applyLook } = await import('ky/src/commands/tablestyles.js')
applyLook('band-blue')
await wait(60)
o.look = {
  attr: table().n.attrs.look,
  header: [css(0, 0).backgroundColor, css(0, 0).color, css(0, 0).fontWeight],
  bands: [1, 2, 3].map(r => css(r, 0).backgroundColor),
  frame: [css(0, 0).borderTopStyle, css(1, 0).borderBottomColor],
  text: getComputedStyle(lines()[0].cells[0].querySelector('p')).color
}
for (const part of ['total', 'first', 'cols', 'rows']) await click(`.ribbon [data-look-part=${part}]`)
o.options = {
  attr: table().n.attrs.look,
  checked: [...document.querySelectorAll('.ribbon [data-look-part][aria-checked=true]')].map(b => b.dataset.lookPart),
  total: [css(3, 1).fontWeight, css(3, 1).borderTopStyle],
  first: [css(1, 0).fontWeight, css(1, 1).fontWeight],
  columns: [0, 1, 2].map(c => css(1, c).backgroundColor)
}
const pause = () => wait(650) // פעולות רצופות מהירות מצטרפות לביטול אחד
await pause()
await click('.ribbon [data-look-part=last]')
runCommand('undo')
o.optionUndo = table().n.attrs.look
// רקע וקו שנקבעו לתא גוברים על הסגנון; ניקוי מסיר הכול
v.dispatch(v.state.tr.setNodeMarkup(place(1, 1), null, { ...at(1, 1), background: '#ffeeaa' }))
Object.assign(pen, { style: 'single', width: 3, color: '#c00000' })
runCommand('table_edge_bottom')
o.manual = [css(1, 1).backgroundColor, css(1, 1).borderBottomWidth, css(1, 1).borderBottomColor, table().n.attrs.look]
runCommand('table_borders_outer')
o.shapeOverLook = [table().n.attrs.borders, at(1, 1).edges, css(1, 1).borderBottomStyle, css(0, 0).backgroundColor]
runCommand('table_look_clear')
o.cleared = [table().n.attrs.look, table().n.attrs.borders, at(1, 1).background, lines()[0].cells[0].style.cssText]

// ---------- גבולות לתאים ----------
await open(P('לפני'), grid(), P('אחרי'))
const edges = (r, c) => at(r, c).edges
pick([1, 1], [2, 2])
Object.assign(pen, { style: 'dashed', width: 1.5, color: '#0000ff' })
runCommand('table_edge_outside')
o.outside = {
  corner: edges(1, 1),
  inner: edges(2, 2),
  neighbours: [edges(0, 1), edges(1, 0), edges(3, 2), edges(3, 0)],
  shown: [css(1, 1).borderTopStyle, css(1, 1).borderRightColor, css(1, 1).borderBottomStyle]
}
// לחיצה שנייה מסירה, וביטול מחזיר
await pause()
runCommand('table_edge_outside')
o.toggled = edges(1, 1)
runCommand('undo')
o.edgesUndo = [edges(1, 1), edges(0, 1)]
runCommand('table_borders_all')
caret(1, 1)
runCommand('table_edge_right')
runCommand('table_edge_down')
o.right = [edges(1, 1), edges(1, 0), css(1, 1).backgroundImage.startsWith('linear-gradient')]
runCommand('table_edge_none')
o.none = [edges(1, 1), css(1, 1).borderTopStyle, css(1, 1).borderTopColor]
runCommand('table_borders_all')
o.whole = [table().n.attrs.borders, edges(1, 1), edges(0, 1)]

// שורה שמתווספת אחרי האחרונה: קו המסגרת עובר אליה
pick([3, 0], [3, 2])
Object.assign(pen, { style: 'single', width: 2.25, color: '#000000' })
runCommand('table_edge_bottom')
runCommand('table_row')
o.added = { last: edges(3, 0), added: edges(4, 0) }
// Tab בתא האחרון: גם השורה הזו מקבלת את קו המסגרת
caret(4, 2)
await pause()
v.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
o.tab = [table().n.childCount, edges(4, 2), edges(5, 2), v.state.selection.$from.parent.textContent]
runCommand('undo')
// תא ממוזג מקבל את הקו של התא האחרון
pick([3, 0], [4, 1])
runCommand('table_merge')
o.merged = [at(3, 0).colspan, at(3, 0).rowspan, edges(3, 0)]

// ---------- מברשת ----------
await open(P('לפני'), grid(), P('אחרי'))
caret(0, 0)
Object.assign(pen, { style: 'double', width: 0.75, color: '#008000' })
runCommand('table_border_paint')
const target = lines()[1].cells[1],
  box = target.getBoundingClientRect()
const press = (x, y) =>
  target.dispatchEvent(
    new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y })
  )
press(box.left + 40, box.bottom - 3)
press(box.right - 2, box.top + 15)
press(box.left + box.width / 2, box.top + box.height / 2 + 100)
o.paint = { cursor: css(1, 1).cursor, edges: edges(1, 1), on: commands.get('table_border_paint').active() }
v.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
o.paintOff = [commands.get('table_border_paint').active(), v.dom.classList.contains('border-paint')]

// ---------- מקום הטקסט בתא, כיוון הטקסט, קווי רשת ----------
pick([2, 0], [3, 1])
await pause()
runCommand('table_place_middle_center')
o.place = {
  valign: [at(2, 0).valign, at(3, 1).valign, at(1, 1).valign],
  align: [table().n.child(2).child(0).firstChild.attrs.align, css(2, 0).verticalAlign],
  active: ['middle_center', 'top_right'].map(p => commands.get('table_place_' + p).active(v.state))
}
runCommand('undo')
o.placeUndo = [at(2, 0).valign, table().n.child(2).child(0).firstChild.attrs.align]
o.turn = [1, 2, 3].map(() => {
  runCommand('table_turn')
  return [at(2, 0).turn, css(2, 0).writingMode]
})
runCommand('table_borders_none')
o.gridlines = [css(1, 1).borderTopColor]
runCommand('table_gridlines')
o.gridlines.push(css(1, 1).borderTopColor)
runCommand('table_gridlines')

// ---------- כיוון, הזחה ושוליים ----------
await open(P('לפני'), grid({ dir: 'ltr', pad: [2, 5, 2, 1] }), grid({ indent: 20 }), P('אחרי'))
const [first, second] = [...v.dom.querySelectorAll('table')],
  mm = px => Math.round((px * 25.4) / 96)
const [a, b] = [...first.rows[0].cells].map(c => c.getBoundingClientRect())
o.ltr = {
  order: a.left < b.left,
  text: getComputedStyle(first.rows[0].cells[0].querySelector('p')).direction,
  padding: ['Top', 'Left', 'Bottom', 'Right'].map(s =>
    mm(parseFloat(getComputedStyle(first.rows[0].cells[0])['padding' + s]))
  )
}
o.indent = [
  mm(first.offsetWidth - second.offsetWidth),
  mm(first.getBoundingClientRect().right - second.getBoundingClientRect().right)
]
Object.assign(pen, { style: 'single', width: 1, color: '#ff0000' })
caret(1, 1)
runCommand('table_edge_right') // בטבלה משמאל לימין הימין הוא סוף התא
o.ltrRight = [edges(1, 1), css(1, 1).borderRightColor]

// ---------- טבלה ארוכה: הפסים והכותרת ממשיכים נכון בעמוד הבא ----------
const long = N.table.create({ look: 'band-green header rows total' }, [
  row(cell('מספר', null, true), cell('פירוט', null, true)),
  ...Array.from({ length: 70 }, (_, i) => row(cell('שורה ' + (i + 1)), cell('קצר')))
])
const measure = document.createElement('div'),
  out = document.createElement('div')
measure.style.cssText = 'position:absolute;left:-30000px;top:0'
out.style.cssText = 'position:absolute;left:0;top:0;z-index:-1'
document.body.append(measure, out)
const engineWas = app.prefs.layoutEngine
for (const engine of ['lines', 'book']) {
  app.prefs.layoutEngine = engine
  const doc = N.doc.create(null, [P('לפני'), long, P('אחרי')])
  const { pages } = await layoutDocument(doc, example('writing').meta, measure, out, {})
  const parts = pages.flatMap(p => [...p.querySelectorAll('table')])
  const fill = r => getComputedStyle(r.cells[0]).backgroundColor
  const body = parts.flatMap(t => [...t.rows].filter(r => r.cells[0].textContent.startsWith('שורה')))
  o['engine_' + engine] = {
    parts: parts.length > 1,
    heads: [...new Set(parts.map(t => fill(t.rows[0]) + ' ' + getComputedStyle(t.rows[0].cells[0]).color))],
    rows: body.length,
    // שורות אי־זוגיות צבועות, זוגיות לא, והאחרונה היא שורת הסיכום
    bands: body
      .slice(0, -1)
      .every(
        (r, i) =>
          fill(r) === (i % 2 ? 'rgba(0, 0, 0, 0)' : 'rgb(226, 240, 217)') &&
          r.cells[0].textContent === 'שורה ' + (i + 1)
      ),
    total: getComputedStyle(body.at(-1).cells[0]).fontWeight
  }
}
app.prefs.layoutEngine = engineWas
measure.remove()
out.remove()

// ---------- דפי הכתיבה: הכותרת שחוזרת נראית כמו המקור, גם אחרי החלפת סגנון ----------
const meta = newDocMeta('טבלה ארוכה')
meta.settings.printLayout = true // בפריסת הדפסה הטבלה נחתכת בין השורות
addTab(makeTab(N.doc.create(null, [long, P('סוף')]), meta))
v = app.view
await wait(400)
app.ui.writeLayout('pages')
const heads = () => [...v.dom.querySelectorAll('.pw-headrep th')].map(th => getComputedStyle(th).backgroundColor)
const settled = async test => {
  for (let i = 0; i < 60 && !test(); i++) await wait(100)
}
await settled(() => heads().length)
o.pages = [...new Set(heads())]
caret(1, 0)
applyLook('band-wine')
await settled(() => heads()[0] === 'rgb(123, 32, 54)')
o.pagesNext = [...new Set(heads())]

// ---------- קובץ, העתקה, HTML; טבלה רגילה נשארת בלי שדות חדשים ----------
const rich = N.table.create({ look: 'book header', dir: 'ltr', indent: 12, pad: [1, 2, 1, 2], borders: 'outer' }, [
  row(
    cell('א', { edges: { top: 'single 1 #ff0000', end: 'none', up: 'dotted 0.5 #00ff00' }, pad: [3, 3, 3, 3] }),
    cell('ב', { turn: 'up', valign: 'bottom' })
  ),
  row(cell('ג'), cell('ד', { turn: 'down' }))
])
await open(rich, P('סוף'))
const saved = parseFile(JSON.stringify(serializeTab(app.tab)))
o.reopened = saved.doc.eq(v.state.doc) && !saved.copyOnly
const { DOMParser: Reader } = await import('prosemirror-model')
const { dom: clip } = v.serializeForClipboard(v.state.doc.slice(0, table().n.nodeSize))
const pasted = Reader.fromSchema(schema).parse(clip).firstChild
const looks = t => JSON.stringify([t.attrs, t.content.content.map(r => r.content.content.map(c => c.attrs))])
o.pasted = looks(pasted) === looks(table().n)
const old = serializeTab(makeTab(N.doc.create(null, [grid()]), newDocMeta('ישן'))).doc.content[0]
o.slim = [Object.keys(old.attrs), Object.keys(old.content[0].content[0].attrs)]
const html = new DOMParser().parseFromString(
  await exportHTML(N.doc.create(null, [grid({ look: 'band-blue header rows' })]), app.meta),
  'text/html'
)
o.html = [0, 1, 2].map(r => html.querySelectorAll('tr')[r].cells[0].style.backgroundColor)
// הקובץ עומד בפני עצמו: גם טבלה רגילה וגם "קווים לרוחב" נראות בו כמו ברושם
const frame = document.createElement('iframe')
frame.srcdoc = await exportHTML(N.doc.create(null, [grid(), grid({ borders: 'horiz' })]), app.meta)
document.body.append(frame)
await new Promise(r => (frame.onload = r))
o.htmlLines = [...frame.contentDocument.querySelectorAll('table')].map(t => {
  const s = frame.contentWindow.getComputedStyle(t.rows[1].cells[1])
  return [s.borderTopStyle, s.borderLeftStyle, frame.contentWindow.getComputedStyle(t).borderCollapse]
})
frame.remove()
// ערך לא תקין מקובץ ששונה ביד לא נכנס לעיצוב
await open(
  N.table.create({ look: 'x;y', pad: ['1;color:red', 1, 1, 1], indent: 'a' }, [
    row(cell('א', { edges: { top: 'single 1 red;}', start: 'single 99 #000000' }, pad: 'x' }))
  ]),
  P('סוף')
)
o.unsafe = [lines()[0].cells[0].style.cssText.includes('red'), v.dom.querySelector('table').style.marginRight]

// ---------- מחוץ לטבלה, בחיבור ריק: הסבר ולא שגיאה ----------
await open(P(''))
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1)))
const ids = [...commands.keys()].filter(id => /^table_(edge|opt|place|look|turn|styles|margins|border)/.test(id))
o.outsideTable = [ids.length, ids.filter(id => runCommand(id) !== false && id !== 'x'), v.state.doc.childCount]
document.querySelectorAll('.dlg-x').forEach(b => b.click())
return o
