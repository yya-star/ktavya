// חיבור בטורים: עורך הגוף בטורים, אבל ביאור או כותרת צד שנפתחים לעריכה בתוך הדף – בטור אחד
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const e = example('writing')
app.prefs.newDocLayout = 'print'
PL.applyNewDocLayout(e.meta)
e.meta.layout.body.columns = 2
F.addTab(F.makeTab(e.doc, e.meta))
await w(1000)
if (!app.pageWrite?.active) {
  const built = app.once('pagewrite')
  app.ui.setView('write')
  app.ui.writeLayout('pages')
  await built
}
// כותרת צד בסוף הפסקה הראשונה
const sideSys = e.meta.systems.find(s => s.role === 'side')?.id
let at = null
app.view.state.doc.descendants((n, pos) => {
  if (at == null && n.type.name === 'paragraph') at = pos + n.nodeSize - 1
})
if (sideSys && at != null)
  app.view.dispatch(
    app.view.state.tr.insert(
      at,
      schema.nodes.note.create({ id: newId('n'), sys: sideSys }, schema.text('כותרת צד ארוכה'))
    )
  )
await w(1500)
const pw = app.pageWrite
const opened = {}
for (const [name, q] of [
  ['note', '.pw-row[data-nid]:not(.pw-side) .pw-txt'],
  ['side', '.pw-side']
]) {
  const target = pw.paper.querySelector(q)
  if (!target) continue
  target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  target.click()
  await w(600)
  const ed = [...pw.paper.querySelectorAll('.ProseMirror')].find(x => x !== app.view.dom)
  opened[name] = ed ? getComputedStyle(ed).columnCount : 'none'
}
return {
  bodyCols: getComputedStyle(app.view.dom).columnCount,
  opened
}
