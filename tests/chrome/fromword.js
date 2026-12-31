// מסמך שנשלח מהתוסף ל־Word (‎--word) נפתח ישר בעמודים; שליחה חוזרת מחליפה את העותק
const { exportDOCX } = await import('ky/src/io/export.js')
const F = await import('ky/src/io/fileops.js')
const { app } = await import('ky/src/ctx.js').catch(() => ({ app: window.app }))
const { example } = await import('ky/src/doc/examples.js')
const e = example('writing'),
  meta = JSON.parse(JSON.stringify(e.meta))
const modes = Object.fromEntries(meta.systems.map(s => [s.id, 'footnote']))
const { blob } = exportDOCX(e.doc, meta, { modes })
const f = new File([blob], 'ספר.docx')
const n0 = app.tabs.length
await F.openFromWord(f)
const n1 = app.tabs.length
await F.openFromWord(f)
const n2 = app.tabs.length
await new Promise(r => setTimeout(r, 3000))
const notes = []
app.view.state.doc.descendants(n => {
  if (n.type.name === 'note') notes.push(n.attrs.sys)
  return true
})
const orig = []
e.doc.descendants(n => {
  if (n.type.name === 'note') orig.push(n.attrs.sys)
  return true
})
return {
  n0,
  n1,
  n2,
  view: app.prefs.view,
  same: JSON.stringify(notes) === JSON.stringify(orig),
  nNotes: notes.length,
  pages: document.querySelectorAll('article.page').length
}
