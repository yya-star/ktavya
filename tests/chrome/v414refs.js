// חלונית "מראי מקומות": הרשימה לפי סדר הספרים, מעבר למקום בטקסט ובתוך הערה, מופע הבא בלחיצה נוספת, ועדכון אחרי כתיבה
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { runCommand } = await import('ky/src/commands.js')
const { newId } = await import('ky/src/util.js')
const wait = (ms = 300) => new Promise(r => setTimeout(r, ms))
const o = {}
await app.file.newDoc('plain')
await wait(500)
const view = docState.view,
  T = (t, ...marks) => S.text(t, marks),
  P = (...c) => S.nodes.paragraph.create({ id: newId() }, c)
const set = (...nodes) => view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, nodes))
const list = () => [...document.querySelectorAll('.src-kind, .src-book')].map(x => x.textContent)
set(P(T('ענף ועלה')))
runCommand('source_refs')
await wait()
o.empty = [list(), !!document.querySelector('.outline .ol-empty')]
const sys = docState.meta.systems.find(s => s.role === 'foot').id
const note = S.nodes.note.create({ id: 'n1', sys }, T('עלה, בראשית א, ב'))
const gone = S.marks.del.create({ author: 'x', date: '' })
set(
  P(T('ענף (שבת ל.) ירוק'), note, T(' ועוד שבת ל ע״א')),
  P(T('יואל א, ב ענף '), T('יואל ג, ד', gone), T(' או״ח סימן ב'))
)
await wait(900)
o.list = list()
const press = name => [...document.querySelectorAll('.src-place')].find(b => b.textContent.startsWith(name)).click()
const chosen = v => v.state.doc.textBetween(v.state.selection.from, v.state.selection.to)
const at = []
for (let i = 0; i < 3; i++) {
  press('ל ע״א')
  await wait()
  at.push([chosen(view), view.state.selection.from])
}
o.cycle = [at[0][0], at[1][0], at[0][1] !== at[1][1], at[0][1] === at[2][1]]
press('א, ב')
await wait()
o.inNote = [docState.activeInner?.node.attrs.id, docState.activeInner && chosen(docState.activeInner.innerView)]
return o
