// הזחת שורה שנייה בפסקה שממשיכה לטור הבא או לעמוד הבא: ההזחה זהה לזו של פסקה שלמה (לא כוללת את רוחב הטור)
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { example } = await import('ky/src/doc/examples.js')
const e = example('columns')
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
await w(1000)
const tr = app.view.state.tr
app.view.state.doc.descendants((n, pos) => {
  if (n.type.name === 'paragraph') tr.setNodeMarkup(pos, null, { ...n.attrs, indent2: true })
})
app.view.dispatch(tr)
await w(2500)
const whole = [],
  split = []
for (const p of document.querySelectorAll('.paper p.smart-indent')) {
  const indent = parseFloat(getComputedStyle(p).getPropertyValue('--ky-indent')) || 0
  ;(p.getClientRects().length > 1 ? split : whole).push(indent)
}
const top = Math.max(...whole)
return {
  pages: !!app.pageWrite?.active,
  columns: !!app.pageWrite?.colInfo,
  splitSome: split.length > 0,
  // פסקה מפוצלת לא מקבלת הזחה גדולה מזו של הפסקאות השלמות
  splitLikeWhole: split.every(x => x <= top + 1)
}
