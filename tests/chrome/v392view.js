// תצוגה: שורת המצב החיה, ספירת מילים, זום בדפי הכתיבה ובעימוד הספר, וחלון "מעבר אל"
const { app } = await import('ky/src/ctx.js')
const { runCommand, shortcutMap } = await import('ky/src/commands.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const o = {}
const P = (...parts) =>
  N.paragraph.create(
    { id: newId() },
    parts.map(p => (typeof p === 'string' ? schema.text(p) : p))
  )
const H = (level, text) => N.heading.create({ id: newId(), level }, schema.text(text))
const note = text => N.note.create({ id: newId('n'), sys: 's1' }, schema.text(text))
const LONG = 'שורה של טקסט לבדיקה. '.repeat(30).trim()

await app.file.newDoc('plain')
await wait(500)
const v = app.view
const blocks = [H(1, 'פתיחה'), P('מילה', note('ביאור של ארבע מילים'), ', ועוד שתיים.')]
for (let i = 0; i < 24; i++) {
  if (i % 8 === 0) blocks.push(H(2, 'פרק ' + (i / 8 + 1)))
  blocks.push(P(LONG))
}
blocks.push(N.section_break.create({ id: newId() }))
blocks.push(
  N.table.create(null, [
    N.table_row.create(null, [N.table_cell.create(null, P('תא')), N.table_cell.create(null, P('שני'))])
  ])
)
blocks.push(P('סוף דבר.'))
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, blocks))
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1)))
app.meta.settings.bookmarks = [{ id: 'bm1', target: v.state.doc.child(1).attrs.id, name: 'הסימנייה שלי' }]
app.metaChanged()
await wait(1200)

const status = c => document.querySelector('.status .' + c)
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const button = name => [...dlg().querySelectorAll('.dlg-foot button')].find(b => b.textContent === name)
const close = async () => {
  document.querySelector('.dlg .dlg-x')?.click()
  await wait(80)
}
const caret = pos => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos)).scrollIntoView())

// ---------- שורת המצב ----------
const pages = app.pageWrite.pages.length
o.pages = pages > 2
o.first = status('st-pages').textContent === `עמוד 1 מתוך ${pages}`
caret(v.state.doc.content.size - 2)
await wait(500)
o.last = status('st-pages').textContent === `עמוד ${pages} מתוך ${pages}`
document.querySelector('.editor-pane').scrollTop = 0
await wait(400)
o.scrolled = status('st-pages').textContent === `עמוד 1 מתוך ${pages}`
const start = v.state.doc.child(0).nodeSize + 1
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, start, start + v.state.doc.child(1).content.size)))
await wait(400)
o.words = status('st-words').textContent.replace(/ מתוך .*/, '')
status('st-words').click()
await wait(200)
const cells = () =>
  [...dlg().querySelectorAll('.wc-tbl tr')].slice(1).map(r => [...r.cells].slice(0, 2).map(c => c.textContent))
o.count = cells()
dlg().querySelector('.wc-notes input').click()
o.countBody = cells().slice(1, 5)
dlg().querySelector('.wc-notes input').click()
await close()
o.key = shortcutMap()['Mod-Shift-g']
status('st-lang').click()
await wait(60)
o.lang = [status('st-lang').textContent, document.querySelectorAll('.menu .mi').length]
document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
// לחיצה ימנית על השורה: רשימת ההצגה
const toggle = async name => {
  document
    .querySelector('.status')
    .dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 600, clientY: 700 }))
  await wait(60)
  ;[...document.querySelectorAll('.menu .mi')].find(m => m.textContent.replace('✓ ', '') === name).click()
  await wait(400)
}
await toggle('פסקה, שורה ועמודה')
caret(start + v.state.doc.child(1).nodeSize + v.state.doc.child(2).nodeSize + 5)
await wait(400)
o.place = status('st-place').textContent
await toggle('פסקה, שורה ועמודה')
await toggle('מחוון הזום')
o.hidden = [status('st-place').getClientRects().length, status('st-slider').getClientRects().length]
await toggle('מחוון הזום')
o.back = status('st-slider').getClientRects().length

// ---------- זום ----------
const paper = document.querySelector('.paper'),
  pane = document.querySelector('.editor-pane')
const zoom = () => Number(paper.style.zoom)
const near = (a, b) => Math.abs(a - b) < 0.03
runCommand('zoom_width')
await wait(400)
o.width =
  near(paper.getBoundingClientRect().width, pane.clientWidth - 32) ||
  paper.getBoundingClientRect().width / (pane.clientWidth - 32) > 0.98
o.wider = zoom() > 1
document.body.style.width = innerWidth - 200 + 'px'
await wait(400)
o.follows =
  paper.getBoundingClientRect().width <= pane.clientWidth && paper.getBoundingClientRect().width > pane.clientWidth - 60
document.body.style.width = ''
runCommand('zoom_page')
await wait(400)
const scale = () => paper.getBoundingClientRect().width / paper.offsetWidth
o.page = (app.meta.layout.page.h * 96 * scale()) / 25.4 <= pane.clientHeight && zoom() < 1
runCommand('zoom_100')
await wait(300)
o.full = [zoom(), app.prefs.zoomFit, document.querySelector('.status .zoomv').textContent]
const slider = status('st-slider')
slider.value = '50'
slider.dispatchEvent(new Event('input'))
await wait(200)
o.slider = zoom()
runCommand('zoom_dialog')
await wait(120)
const field = dlg().querySelector('.zd-free')
field.value = '130'
field.dispatchEvent(new Event('input'))
o.freeChosen = dlg().querySelector('input[value=free]').checked
button('אישור').click()
await wait(300)
o.free = zoom()
app.ui.zoom(0)
await wait(200)
o.reset = [app.prefs.zoom, app.prefs.fitSinglePage]
runCommand('zoom_many')
await wait(3500)
const shells = [...document.querySelectorAll('.pages-wrap > .sheet-shell')],
  tops = shells.slice(0, 2).map(s => Math.round(s.getBoundingClientRect().top))
o.many = [
  app.prefs.view,
  tops[0] === tops[1],
  shells[0].getBoundingClientRect().height <= document.querySelector('.pages-pane').clientHeight
]
o.bookPage = status('st-pages').textContent.replace(/\d+$/, 'n')
app.prefs.spread = false
app.ui.setView('write')
await wait(900)

// ---------- מעבר אל ----------
caret(1)
runCommand('goto_page')
await wait(200)
const go = async (kind, text) => {
  const list = dlg().querySelector('.gt-kinds')
  if (list.value !== kind) {
    list.value = kind
    list.dispatchEvent(new Event('change'))
  }
  if (text != null) dlg().querySelector('#ky-goto').value = text
  button('מעבר').click()
  await wait(250)
  return dlg().querySelector('.gt-status').textContent
}
const inBlock = () => v.state.selection.$from.node(1)?.textContent.slice(0, 12)
o.go3 = (await go('page', '3')).startsWith('עמוד 3 מתוך')
o.stay = app.prefs.view
o.goRel = (await go('page', '-1')).startsWith('עמוד 2 מתוך')
app.meta.layout.page.pageNumFmt = 'heb'
app.meta.layout.page.firstPage = 21
app.metaChanged()
await wait(900)
o.goPrinted = await go('page', 'כ"ג')
o.none = (await go('page', '99')).startsWith('אין עמוד 99')
o.section = [await go('section', '2'), v.state.selection.$from.depth > 0]
o.line = await go('line', '2')
o.lineAt = inBlock()
o.note = await go('note', '1')
o.heading = [await go('heading', '3'), inBlock()]
button('הקודם').click()
await wait(200)
o.previous = inBlock()
button('הבא').click()
await wait(200)
o.next = inBlock()
o.table = [await go('table', '1'), v.state.selection.$from.node(1).type.name]
o.bookmark = [dlg().querySelector('.gt-kinds').value, await go('bookmark', '1'), inBlock()]
o.image = await go('image', '1')
await close()
o.unchanged = v.state.doc.childCount === blocks.length

// בתוך ביאור ובמסמך ריק – בלי תקלות
await app.file.newDoc('plain')
await wait(500)
for (const id of ['word_count', 'zoom_dialog', 'goto_page']) {
  runCommand(id)
  await wait(150)
  o[id] = !!dlg()
  await close()
}
return o
