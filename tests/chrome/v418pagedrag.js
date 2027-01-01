// כתיבה על הדף (ui/pages/pagedrag.js): ידיות של תמונה, קו בין עמודות של טבלה וגרירת ציון, ישר על העמוד. כל גרירה היא ביטול
// אחד, Esc מבטל אותה, ולחיצה בלי גרירה לא משנה דבר
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const model = await import('ky/src/doc/model.js')
const { runCommand } = await import('ky/src/commands.js')
const { undo } = await import('prosemirror-history')
const wait = ms => new Promise(r => setTimeout(r, ms))
const canvas = Object.assign(document.createElement('canvas'), { width: 120, height: 60 })
canvas.getContext('2d').fillRect(0, 0, 120, 60)
const src = canvas.toDataURL(),
  N = S.nodes,
  T = 'ענף ועלה בגינה ליד שער ירוק ופרח קטן על אבן לבנה בדרך אל הנחל '
const P = (id, ...kids) => N.paragraph.create({ id }, kids),
  cell = (id, attrs) => N.table_cell.create(attrs, P(id, S.text('ענף'))),
  table = (id, attrs = () => null) =>
    N.table.create(
      {},
      [1, 2].map(r =>
        N.table_row.create(
          {},
          [0, 1, 2].map(i => cell(id + r + i, attrs(i)))
        )
      )
    )
const doc = N.doc.create(null, [
  P('a', S.text(T), N.note.create({ id: 'n', sys: 's1' }, S.text('עלה ושער')), S.text(T + T)),
  N.image.create({ id: 'im', src, width: 40 }),
  P('b', S.text(T), N.inline_image.create({ src, w: 30 }), S.text(T)),
  table('t'),
  P('c', S.text(T)),
  table('u', i => ({ colwidth: [[120, 200, 100][i]] }))
])
const o = {}
const pages = () => document.querySelector('.pages-wrap'),
  at = s => pages().querySelector(s),
  fire = (target, type, x, y, more) =>
    target.dispatchEvent(
      new MouseEvent(type, {
        ...{ bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'mouseup' ? 0 : 1 },
        ...more
      })
    )
const settled = async () => {
  for (let i = 0; i < 100; i++) {
    await wait(50)
    if (!app.pv.state.running && app.pv.onPage.shown === app.view.state.doc) return
  }
}
/** גרירה בעכבר מהאלמנט, dx ו־dy מהנקודה */
const drag = async (from, x, y, dx, dy, { esc = false } = {}) => {
  fire(from, 'mousedown', x, y)
  for (const part of [0.3, 1]) fire(window, 'mousemove', x + dx * part, y + dy * part)
  if (esc) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  fire(window, 'mouseup', x + dx, y + dy)
  await wait(60)
}
const middle = e => {
  const r = e.getBoundingClientRect()
  return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]
}
const find = want => {
  let got = null
  app.view.state.doc.descendants((n, pos) => void (!got && want(n) && (got = { n, pos })))
  return got
}
const widths = id => {
  const cells = []
  find(n => n.type.name === 'table' && n.firstChild.firstChild.firstChild.attrs.id === id + '10')
    .n.child(0)
    .forEach(c => cells.push(c.attrs.colwidth?.[0] || null))
  return cells
}
const text = () => app.view.state.doc.textContent
/** ביטול אחד מחזיר את המסמך שלפני הפעולה */
const undone = async before => {
  undo(app.view.state, app.view.dispatch)
  const back = app.view.state.doc.eq(before)
  await settled()
  return back
}

const meta = model.newDocMeta('בדיקה')
meta.settings.printLayout = false
model.switchTemplate(meta, 'regular')
F.addTab(F.makeTab(doc, meta))
runCommand('view_onpage')
await settled()
const before = app.view.state.doc

// תמונה בשורה משלה: לחיצה מסמנת ומציגה ידיות, והמסמך לא משתנה
const click = async e => {
  e.scrollIntoView({ block: 'center' })
  const [x, y] = middle(e)
  fire(e, 'mousedown', x, y)
  fire(window, 'mouseup', x, y)
  await wait(60)
}
await click(at('figure img'))
await wait(150)
o.selected = [app.view.state.selection.node?.type.name, pages().querySelectorAll('.op-frame .ih').length]
const near = (a, b) => Math.abs(a - b) < 2
const around = (frame, e) => {
  const a = frame.getBoundingClientRect(),
    b = e.getBoundingClientRect()
  return near(a.left, b.left) && near(a.top, b.top) && near(a.width, b.width) && near(a.height, b.height)
}
o.frame = around(at('.op-frame'), at('figure'))
const handle = h => at(`.op-frame .ih-${h}`)
const wide = at('figure').getBoundingClientRect().width
// במרכז: גרירה של שמינית מהרוחב לכל צד מגדילה ברבע
await drag(handle('e'), ...middle(handle('e')), wide / 8, 0, { esc: true })
o.esc = [app.view.state.doc.eq(before), !!at('.op-frame[data-size]')]
await drag(handle('e'), ...middle(handle('e')), wide / 8, 0)
o.image = find(n => n.type.name === 'image').n.attrs.width
await settled()
o.imageShown = Math.round((at('figure').getBoundingClientRect().width / wide) * 100)
o.still = [app.view.state.selection.node?.type.name, around(at('.op-frame'), at('figure'))]
o.imageUndo = await undone(before)

// תמונה בתוך השורה
await click(at('.inpic'))
o.inline = [app.view.state.selection.node?.type.name, around(at('.op-frame'), at('.inpic'))]
const inline = at('.inpic').getBoundingClientRect().width
await drag(handle('w'), ...middle(handle('w')), -inline / 2, 0)
o.inlineWidth = find(n => n.type.name === 'inline_image').n.attrs.w
await settled()
o.inlineUndo = await undone(before)

// קו בין שתי עמודות: הראשונה גדלה ב־50, והשנייה קטנה. הטבלה בלי רוחב קבוע, ואחריה טבלה שיש לה
const edgeOf = (id, i) => {
  const td = at(`[data-bid="${id}1${i}"]`).closest('td')
  td.scrollIntoView({ block: 'center' })
  const r = td.getBoundingClientRect()
  return [td, r.left + 1, (r.top + r.bottom) / 2, r.width / td.offsetWidth]
}
for (const id of ['t', 'u']) {
  const [td, x, y, zoom] = edgeOf(id, 0)
  fire(td, 'mousemove', x, y, { buttons: 0 })
  const hover = pages().classList.contains('col-resize-hover'),
    was = [0, 1, 2].map(i => at(`[data-bid="${id}1${i}"]`).closest('td').offsetWidth)
  await drag(td, x, y, -50 * zoom, 0)
  const now = widths(id)
  await settled()
  const shown = [0, 1, 2].map(i => at(`[data-bid="${id}1${i}"]`).closest('td').offsetWidth)
  o['edge_' + id] = [
    hover,
    ...now.map((w, i) => Math.round(w - was[i])),
    shown.every((w, i) => Math.abs(w - now[i]) < 3)
  ]
  o[id + 'Undo'] = await undone(before)
}

// ציון: לחיצה פותחת את הביאור, וגרירה מעבירה אותו לסוף המילה שמתחת לעכבר
const line = at('[data-bid="c"] .ln') || at('[data-bid="c"]')
line.scrollIntoView({ block: 'center' })
const mark = at('.nmark[data-nid="n"]'),
  [mx, my] = middle(mark),
  range = document.createRange(),
  words = document.createTreeWalker(line, NodeFilter.SHOW_TEXT).nextNode()
range.setStart(words, 5)
range.setEnd(words, 6)
const r = range.getBoundingClientRect()
await drag(mark, mx, my, (r.left + r.right) / 2 - mx, (r.top + r.bottom) / 2 - my)
const moved = find(n => n.type.name === 'note'),
  $moved = app.view.state.doc.resolve(moved.pos)
o.mark = [$moved.parent.attrs.id, $moved.parent.textBetween(0, $moved.parentOffset), moved.n.textContent]
o.bar = document.querySelectorAll('.marker-drop, .marker-dragging').length
o.text = text().length === before.textContent.length
await settled()
o.markUndo = await undone(before)
await click(at('.nmark[data-nid="n"]'))
await wait(200)
o.opened = app.activeInner?.node.attrs.id || null
o.same = app.view.state.doc.eq(before)

// מסמך סופי: תמונה מסתמנת וביאור נפתח, אבל אין ידיות, אין קו ואין גרירה
const { closeNote } = await import('ky/src/editor/notes/view.js')
if (app.activeInner) closeNote(app.activeInner)
const { setFinal } = await import('ky/src/editor/finaldoc.js')
o.closed = !app.activeInner
setFinal(true)
await settled()
await click(at('figure img'))
await wait(150)
o.finalPicture = [app.view.state.selection.node?.type.name, pages().querySelectorAll('.op-frame').length]
/** מה מוצג באמצע הגרירה */
const during = async (from, x, y) => {
  fire(from, 'mousedown', x, y)
  for (const d of [20, 40]) fire(window, 'mousemove', x - d, y)
  const shown = document.querySelectorAll('.col-resize-guide, .marker-drop, .marker-dragging').length
  fire(window, 'mouseup', x - 40, y)
  await wait(60)
  return shown
}
const [td, ex, ey] = edgeOf('t', 0)
fire(td, 'mousemove', ex, ey, { buttons: 0 })
o.finalEdge = [pages().classList.contains('col-resize-hover'), await during(td, ex, ey)]
at('.nmark[data-nid="n"]').scrollIntoView({ block: 'center' })
o.finalMark = [await during(at('.nmark[data-nid="n"]'), ...middle(at('.nmark[data-nid="n"]')))]
await wait(200)
o.finalMark.push(app.activeInner?.node.attrs.id || null)
o.finalSame = app.view.state.doc.eq(before)
return o
