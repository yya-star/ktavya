// הרצועה הצפופה: הגובה, "כלים תורניים" ו"עריכה" בשלוש שורות עם שמות, "נעילת עיצוב" בקבוצת הגופן, תמיד עם השם, ויצירת תבנית מחלונית צורת הדף
const { app } = await import('ky/src/ctx.js')
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms))
const q = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
const o = {}
const set = async change => {
  Object.assign(app.prefs, change)
  app.applyTheme()
  app.emit('ribbon')
  app.ui.applyLayout()
  await wait()
}
// השורות של הכפתורים בקבוצה: לפי הקצה העליון
const lines = id => new Set(all(`[data-g=${id}] .of-rows > *`).map(n => Math.round(n.getBoundingClientRect().top))).size
const labels = id =>
  all(`[data-g=${id}] .lbl`)
    .filter(n => n.offsetWidth)
    .map(n => n.textContent)
const cut = () =>
  all('.ribbon .rb .lbl')
    .filter(n => n.offsetWidth && n.scrollWidth > n.clientWidth + 1)
    .map(n => n.textContent)

await set({ familiarUi: true, visualOffice: true, ribbonRows: 0, ribbonTab: 'home', view: 'write' })
await app.file.newDoc('plain')
await wait(500)
o.height = q('.ribbon').offsetHeight
o.torah = [lines('h_torah'), labels('h_torah')]
o.edit = [lines('h_edit'), labels('h_edit')]
o.font = lines('h_font')
o.cut = cut()
const bottom = q('.ribbon').getBoundingClientRect().bottom
o.inside = all('.ribbon .rb').every(b => b.getBoundingClientRect().bottom <= bottom)

const fixed = q('[data-g=h_font] [data-cmd=fixed_format]')
const name = fixed.querySelector('.lbl')
q('[data-g=h_font]').classList.add('ribbon-tight')
o.lockNamed = [name.textContent, getComputedStyle(name).display !== 'none']
q('[data-g=h_font]').classList.remove('ribbon-tight')
fixed.click()
await wait()
o.fixed = [q('[data-g=h_font] [data-cmd=fixed_format]').classList.contains('on')]
q('[data-g=h_font] [data-cmd=fixed_format]').click()
await wait()
o.fixed.push(q('[data-g=h_font] [data-cmd=fixed_format]').classList.contains('on'))

// האייקון מבצע, החץ פותח
const { TextSelection } = await import('prosemirror-state')
const menuOpen = () => all('.menu').some(m => m.getClientRects().length)
const colours = () => {
  const found = []
  app.view.state.doc.descendants(n => n.marks.forEach(m => m.type.name === 'color' && found.push(m.attrs.color)))
  return found
}
app.view.dispatch(app.view.state.tr.insertText('מילה לצבוע', 1))
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, 1, 5)))
q('[data-paint=color]').click()
await wait()
o.icon = [colours(), menuOpen(), q('[data-paint=color]').title]
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, 1, 5)))
q('[data-paint=color] + .split-more').click()
await wait()
o.arrow = [colours(), menuOpen()]
all('.menu *')
  .find(n => !n.children.length && n.textContent.trim() === 'כחול')
  .click()
await wait()
o.chosen = [colours(), menuOpen(), q('[data-paint=color]').title]
o.choices = all('.ribbon :is(.split-more, .om-more)').map(b => b.title)

q('[data-tool=pageshape]').click()
await wait()
o.links = all('.shape-links button').map(b => b.textContent)
all('.shape-links button')
  .find(b => /תבנית משלי/.test(b.textContent))
  .click()
await wait(500)
o.wizard = q('.dlg h3, .dlg-head')?.textContent.trim().slice(0, 40)
all('.dlg-x').forEach(x => x.click())
await wait()

app.view.focus()
await wait()
o.focusLine = getComputedStyle(q('.main > .editor-pane')).boxShadow

await set({ ribbonRows: 2 })
o.two = q('.ribbon').offsetHeight
await set({ ribbonRows: 0, visualOffice: false })
o.plainLook = q('.ribbon').offsetHeight
await set({ visualOffice: true })
return o
