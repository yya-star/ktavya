// קובץ Word רגיל (לא מכתביא) עם שני טורים: נפתח במצב Word, הטורים נקראים, ובדפי הכתיבה מוצגים בטורים
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const O = await import('ky/src/io/fileops/open.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const src = Uint8Array.from(atob(window.FIXW['cols2.docx']), c => c.charCodeAt(0))
const file = new File([src], 'cols2.docx')
await O.openFile(file)
await w(2500)
const o = {
  word: !!app.meta.word,
  title: app.meta.title,
  tabs: app.tabs.length,
  dlg: document.querySelector('.dlg, .dialog, [role=dialog]')?.textContent?.slice(0, 120)
}
const secs = []
app.view.state.doc.forEach(n => n.type.name === 'section_break' && secs.push(n.attrs.cols))
o.sections = secs
o.bodyColumns = app.meta.layout.body.columns
app.ui.setView('write')
await w(1500)
o.writeCols = getComputedStyle(app.view.dom).columnCount
o.errors = app.errors.length
return o
