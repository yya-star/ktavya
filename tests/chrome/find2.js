const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
for (const k of ['writing', 'sa']) {
  const e = example(k)
  addTab(makeTab(e.doc, e.meta))
}
await w(500)
app.ui.find(false)
await w(200)
const box = document.querySelector('.findbar'),
  q = box.querySelector('input[type=text]')
q.value = 'לדוגמא'
q.dispatchEvent(new Event('input'))
await w(400)
const one = box.querySelector('.fcount').textContent
q.value = 'לדוגמה'
q.dispatchEvent(new Event('input'))
await w(400)
const two = box.querySelector('.fcount').textContent
const sel = box.querySelector('select[title="היקף החיפוש"]')
sel.value = 'tabs'
sel.dispatchEvent(new Event('change'))
await w(600)
const multi = box.querySelector('.fcount').textContent,
  groups = [...box.querySelectorAll('.fgroup')].map(x => x.textContent)
const firstTitle = app.tab.meta.title
box.querySelector('.fgroup + button').click()
await w(500)
const after = app.tab.meta.title,
  selTxt = app.view.state.doc.textBetween(app.view.state.selection.from, app.view.state.selection.to)
sel.value = 'all'
sel.dispatchEvent(new Event('change'))
await w(800)
const all = box.querySelector('.fcount').textContent
// finals
sel.value = 'doc'
sel.dispatchEvent(new Event('change'))
q.value = 'המבהירה את סדר'
q.dispatchEvent(new Event('input'))
await w(300)
const sec = box.querySelector('.fres small')?.textContent
return { one, two, multi, groups, firstTitle, after, selTxt, all, sec }
