// כותרות צד בשוליים מראה: הכפתור "+ כותרת צד" באותו צד שבו נמצאת כותרת הצד של העמוד (גם אחרי שכבר יש אחת),
// והעוגן שבטקסט לא מודפס
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { standardPrint } = await import('ky/src/ui/pages/standardprint.js')
const e = example('writing')
app.prefs.newDocLayout = 'print'
PL.applyNewDocLayout(e.meta)
e.meta.layout.page.mirror = true
F.addTab(F.makeTab(e.doc, e.meta))
await w(1000)
if (!app.pageWrite?.active) {
  const built = app.once('pagewrite')
  app.ui.setView('write')
  app.ui.writeLayout('pages')
  await built
}
const sideSys = e.meta.systems.find(s => s.role === 'side')?.id
let at = null
app.view.state.doc.descendants((n, pos) => {
  if (at == null && n.type.name === 'paragraph') at = pos + n.nodeSize - 1
})
app.view.dispatch(
  app.view.state.tr.insert(at, schema.nodes.note.create({ id: newId('n'), sys: sideSys }, schema.text('צד')))
)
await w(1500)
const pw = app.pageWrite
const row = pw.margin.querySelector('.pw-side')
const pr = pw.paper.getBoundingClientRect(),
  rr = row.getBoundingClientRect()
const y = (rr.top + rr.bottom) / 2
// העכבר בשוליים של אותו צד שבו כותרת הצד
const x = row.dataset.side === 'l' ? pr.left + 6 : pr.right - 6
pw.paper.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: y + 30 }))
await w(100)
const o = {
  sideOfHeading: row.dataset.side,
  ghostSide: pw.ghost.dataset.side,
  ghostShown: pw.ghost.classList.contains('show')
}
// הדפסה: העוגן של כותרת הצד בגיליון מוסתר
const box = document.createElement('div')
document.body.append(box)
await standardPrint({ into: box })
const anchor = box.querySelector('.nref.grp-side > .nl')
o.anchorInSheet = !!anchor
o.anchorHidden = anchor ? getComputedStyle(anchor).visibility === 'hidden' : null
box.remove()
return o
