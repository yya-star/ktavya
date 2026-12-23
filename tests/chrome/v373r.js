// חלונית העימוד: "רענון העימוד רק בלחיצה" – שינוי בטקסט לא מעמד, כפתור הרענון מסומן; לחיצה – עימוד ומחיקת הסימון.
// שינוי בהגדרות מעמד מיד גם במצב הזה
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const idle = async () => {
  while (app.pv.state.running) await w(50)
}
const meta = M.newDocMeta('רענון')
const paras = []
for (let i = 0; i < 20; i++)
  paras.push(S.nodes.paragraph.create({ id: newId() }, S.text('טקסט לבדיקת הרענון של העימוד. '.repeat(8))))
F.addTab(F.makeTab(S.nodes.doc.create(null, paras), meta))
app.ui.setView('split')
await w(800)
await idle()
const btn = document.querySelector('.pv-refresh')
const o = { button: !!btn, cleanAtStart: !btn?.classList.contains('stale') }
app.prefs.paneRefresh = 'button'
const r0 = app.pv.state.result
const v = app.view
v.dispatch(v.state.tr.insertText('חדש ', 3))
await w(1500)
await idle()
o.noAutoLayout = app.pv.state.result === r0
o.marked = btn.classList.contains('stale')
btn.click()
await w(300)
await idle()
o.clickLayout = app.pv.state.result !== r0
o.clearedAfterClick = !btn.classList.contains('stale')
// שינוי בהגדרות – מעמד גם כשהרענון בלחיצה
const r1 = app.pv.state.result
app.meta.layout.page.top = (app.meta.layout.page.top || 20) + 1
app.metaChanged()
await w(1500)
await idle()
o.metaLayout = app.pv.state.result !== r1
app.prefs.paneRefresh = 'auto'
return o
