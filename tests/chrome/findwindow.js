// חלון החיפוש הצף (בלי סרגלי צד): נראה בכל תצוגה, בתוך המסך גם בחלון צר, ו־Esc סוגר אותו מכל פקד
const { app } = await import('ky/src/ctx.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const box = document.querySelector('.findbar')
const isOpen = () => box.classList.contains('open')
for (const view of ['write', 'pages', 'split']) {
  app.ui.setView(view)
  await wait(300)
  app.ui.find(true)
  await wait(200)
  const r = box.getBoundingClientRect(),
    x = box.querySelector('.fclose').getBoundingClientRect(),
    top = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2)
  o[view] = {
    inside: r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0,
    close: !!top?.closest('.fclose'),
    esc: []
  }
  for (const sel of ['input[type=text]', 'input[type=checkbox]', 'select', '.fmoreopts', '.ftoggle']) {
    if (!isOpen()) app.ui.find(true)
    await wait(50)
    box
      .querySelector(sel)
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    o[view].esc.push(!isOpen())
  }
}
// מעבר תצוגה כשהחלון פתוח: נשאר גלוי
app.ui.setView('write')
await wait(300)
app.ui.find(false)
app.ui.setView('pages')
await wait(300)
o.stays = isOpen() && box.getBoundingClientRect().width > 0
// אזור כתיבה שמתחיל קרוב לקצה המסך (חלון צר): החלון זז פנימה
app.ui.setView('write')
await wait(300)
const pane = document.querySelector('.editor-pane')
pane.getBoundingClientRect = () => new DOMRect(innerWidth - 300, 100, 300, 600)
app.ui.find(true)
o.narrow = box.getBoundingClientRect().right <= innerWidth
delete pane.getBoundingClientRect
box.querySelector('.fclose').click()
o.closed = !isOpen()
return o
