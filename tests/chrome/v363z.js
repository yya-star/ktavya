// בורר הגודל כמו ב־Word: החץ פותח את כל הרשימה עם הגודל הנוכחי מסומן; בחירה מחילה את הגודל על הבחירה
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const ex = example('writing')
addTab(makeTab(ex.doc, ex.meta))
app.prefs.ribbonTab = 'home'
app.emit('ribbon')
await wait(600)
const v = app.view
let pos = null
v.state.doc.descendants((n, p) => {
  if (pos == null && n.type.name === 'paragraph' && n.textContent.length > 10) pos = p + 2
  return pos == null
})
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos, pos + 4)))
await wait(200)
const box = document.querySelector('.ribbon .rsize-box')
box.querySelector('.rsize-arrow').click()
await wait(150)
const list = document.querySelector('.rsize-list')
const o = { items: [...list.children].map(x => x.textContent), marked: list.querySelectorAll('.on').length }
;[...list.children].find(x => x.textContent === '18').click()
await wait(150)
o.closed = !document.querySelector('.rsize-list')
const node = v.state.doc.nodeAt(pos + 1)
o.size = node?.marks.find(m => m.type.name === 'size')?.attrs.pt ?? null
return o
