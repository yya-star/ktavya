// מה שנעשה בעכבר ובמקלדת: המרקר הפעיל, תחנות טאב בסרגל, חלון הסימניות ומעבר בין מסמכים פתוחים
const { app } = await import('ky/src/ctx.js')
const { events } = await import('ky/src/ctx/events.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await wait(500)
const v = app.view,
  o = {},
  $ = (sel, root = document) => root.querySelector(sel)
const P = (text, attrs = {}) => S.nodes.paragraph.create({ id: newId(), ...attrs }, text ? S.text(text) : null)
const set = nodes => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, nodes))
const select = (a, b = a) => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, a, b)))
const marked = () => {
  const out = []
  v.state.doc.descendants(n => {
    const m = n.marks.find(x => x.type.name === 'highlight')
    if (m) out.push(n.text + ' ' + m.attrs.color)
  })
  return out
}

// ---- המרקר: בלי סימון הוא נשאר פעיל, וכל סימון בעכבר נצבע ----
set([P('ראשונה שנייה שלישית')])
select(3)
const pen = () => $('.ribbon [data-paint=highlight]')
const drag = async (a, b) => {
  const p = $('p', v.dom)
  p.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
  select(a, b)
  document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }))
  await wait(60)
}
pen().click()
o.penOn = [document.body.classList.contains('pen-on'), pen().getAttribute('aria-pressed')]
await drag(1, 7)
await drag(8, 13)
o.painted = marked()
o.collapsed = v.state.selection.empty
runCommand('undo')
o.oneStep = marked()
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
await drag(14, 19)
o.afterEsc = [marked().length, document.body.classList.contains('pen-on')]
select(14, 19)
pen().click() // עם סימון – צביעה אחת, והעכבר נשאר רגיל
o.direct = [marked().length, document.body.classList.contains('pen-on')]
select(1)
runCommand('highlight_pen')
runCommand('highlight_pen')
o.secondPress = document.body.classList.contains('pen-on')
$('.ribbon .rb-split:has([data-paint=highlight]) .split-more').click()
;[...document.querySelectorAll('.menu button, .menu [role^=menuitem]')]
  .find(b => b.textContent.trim() === 'ללא מרקר')
  .click()
await drag(1, 20)
o.erased = [marked().length, document.body.classList.contains('pen-erase')]
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

// מברשת העיצוב באה במקום המרקר, ו־Esc מכבה את המרקר בלי לסגור את הביאור
const { docState } = await import('ky/src/ctx/doc.js')
set([P('ראשונה שנייה שלישית')])
select(1)
runCommand('highlight_pen')
runCommand('format_painter')
await drag(8, 13)
o.painterInstead = [marked().length, document.body.classList.contains('pen-on')]
runCommand('format_painter')
if (docState.painterOn) runCommand('format_painter')
select(4)
runCommand('note:s1')
await wait(400)
runCommand('highlight_pen')
docState
  .activeView()
  .dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
await wait(100)
o.escInNote = [!!docState.activeInner, document.body.classList.contains('pen-on')]
runCommand('title_page_plain')
await wait(200)
o.coverFromNote = [!!docState.activeInner, v.state.doc.firstChild.type.name]

// ---- תחנות טאב בסרגל ----
app.prefs.ruler = true
set([P('א\tב\tג'), P('ד\tה', { tabs: '100:end:dot:x' }), P('left\tright', { dir: 'ltr' })])
select(2, v.state.doc.child(0).nodeSize + 2)
events.emit('ribbon')
await wait(200)
const MM = 96 / 25.4
const tabs = () => v.state.doc.children.map(n => n.attrs.tabs)
const ruler = $('.ruler'),
  scale = () => $('.paper').getBoundingClientRect().width / $('.paper').offsetWidth
const fire = (target, type, x, y) =>
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y, pointerId: 1 }))
const edge = side => $('.ruler-text').getBoundingClientRect()[side],
  y = () => ruler.getBoundingClientRect().top + 8
const click = async mm => {
  const x = edge('right') - mm * MM * scale()
  fire($('.ruler-text'), 'pointerdown', x, y())
  fire(window, 'pointerup', x, y())
  await wait(80)
}
const pull = async (i, dx, dy = 0) => {
  const mark = document.querySelectorAll('.ruler-tab')[i],
    b = mark.getBoundingClientRect(),
    x = b.left + b.width / 2
  fire(mark, 'pointerdown', x, y())
  fire(window, 'pointermove', x + dx, y() + dy)
  const tip = $('.ruler-tip').textContent
  fire(window, 'pointerup', x + dx, y() + dy)
  await wait(80)
  return tip
}
await click(30)
o.added = tabs()
$('.ruler-kind').click()
o.kind = $('.ruler-kind').title.includes('מרכז')
await click(60)
o.addedCenter = tabs()
o.shown = [...document.querySelectorAll('.ruler-tab')].map(t => [
  Math.round((edge('right') - t.getBoundingClientRect().left - 7) / MM / scale()),
  t.dataset.align
])
o.moveTip = await pull(0, -10 * MM * scale())
o.moved = tabs()
o.removeTip = await pull(0, 0, 60)
o.removed = tabs()
runCommand('undo')
o.undone = tabs()
$('.ruler-tab:last-of-type').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
await wait(300)
o.dialog = [$('.dlg h2')?.textContent, $('.dlg .ts-list')?.value]
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
await wait(80)
// פסקה משמאל לימין: המרחק נמדד משמאל
select(v.state.doc.content.size - 2)
await wait(150)
{
  $('.ruler-kind').click()
  const x = edge('left') + 40 * MM * scale()
  fire($('.ruler-text'), 'pointerdown', x, y())
  fire(window, 'pointerup', x, y())
  await wait(80)
  o.ltr = tabs()[2]
}
app.prefs.ruler = false
events.emit('ribbon')

// ---- סימניות: שם כפול, שינוי שם, מיון ----
set([P('פסקה ראשונה'), P('פסקה שנייה'), P('פסקה שלישית')])
const names = () => (app.tab.meta.settings.bookmarks || []).map(b => b.name)
const rows = () =>
  [...document.querySelectorAll('.bookmark-list .bookmark-row')].map(r => r.querySelector('button').textContent)
const button = (root, text) => [...root.querySelectorAll('button')].find(b => b.textContent === text)
const add = async (name, at) => {
  select(at)
  runCommand('bookmarks')
  await wait(80)
  const d = $('.bookmark-dialog')
  $('input', d).value = name
  button(d, 'סימון המקום הנוכחי').click()
  return d
}
const close = async d => {
  button(d, 'סגירה').click()
  await wait(60)
}
await close(await add('ב', 2))
await close(await add('א', 30))
let d = await add('א', 16)
o.duplicate = [names(), $('.bookmark-note', d).textContent]
o.byPlace = rows()
$('.bookmark-sort input[value=name]', d).click()
o.byName = rows()
button($('.bookmark-list .bookmark-row', d), 'שינוי שם').click()
$('.bookmark-list input', d).value = 'ב'
button(d, 'שמירת השם').click()
o.renameTaken = names()
$('.bookmark-list input', d).value = 'גמר'
button(d, 'שמירת השם').click()
o.renamed = names()
$('.bookmark-sort input[value=place]', d).click()
await close(d)
runCommand('undo')
o.renameUndo = names()

// ---- מעבר בין מסמכים ----
const press = shift =>
  v.dom.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'F6',
      code: 'F6',
      ctrlKey: true,
      shiftKey: shift,
      bubbles: true,
      cancelable: true
    })
  )
while (app.tabs.length > 1)
  await app.file.closeTab(app.tabs[0] === app.tab ? app.tabs[1] : app.tabs[0], { force: true })
o.single = runCommand('doc_next')
await app.file.newDoc('plain')
await wait(300)
await app.file.newDoc('plain')
await wait(300)
const where = () => app.tabs.indexOf(app.tab)
o.tabs = [app.tabs.length, where()]
press(false)
o.next = where()
press(false)
o.next2 = where()
press(true)
o.prev = where()

// ---- עלון: הפקודות של הטקסט לא עושות בו דבר, ולא נכשלות ----
{
  const { newLeaflet } = await import('ky/src/leaflet/model.js')
  const { serializeTab } = await import('ky/src/io/storage.js')
  const { doc, meta } = newLeaflet('sources')
  const text = JSON.stringify(serializeTab({ ...app.tab, meta, title: meta.title }, { doc }))
  await app.file.openText(text, 'עלון.ktav')
  await wait(800)
  const before = JSON.stringify(v.state.doc.toJSON())
  o.leaflet = [
    !!app.tab.meta.leaflet,
    ['highlight_pen', 'field_title', 'cover_remove', 'title_page_plain'].map(id => runCommand(id)),
    JSON.stringify(v.state.doc.toJSON()) === before,
    document.body.classList.contains('pen-on')
  ]
}
return o
