// חלון "טורים" – "חל על" לפי סוג תוכן בכל החיבור: גוף הטקסט, כל הכותרות, רמת כותרת, סגנון (נשמר בסגנון;
// פסקאות מהסוג הזה עם טורים משלהן חוזרות לסגנון).
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
app.prefs.newDocLayout = 'print'
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { colsFor } = await import('ky/src/doc/sections.js')
const C = await import('ky/src/ui/dialogs/columns.js')
const p = (t, a = {}) => S.nodes.paragraph.create({ id: newId(), ...a }, S.text(t)),
  h = (t, l) => S.nodes.heading.create({ id: newId(), level: l }, S.text(t))
const meta = PL.applyNewDocLayout(M.newDocMeta('טורים לסגנון'))
meta.layout.body.columns = 2
F.addTab(
  F.makeTab(
    S.nodes.doc.create(null, [
      h('פרק', 1),
      h('סימן', 2),
      p('גוף'),
      p('מקור', { style: 'source', cols: 2 }),
      p('מקור שני', { style: 'source' })
    ]),
    meta
  )
)
app.ui.writeLayout('pages')
await w(1500)
const o = {},
  cf = i => colsFor(app.meta, app.view.state.doc.child(i), null)
// החלון: האפשרויות
C.columnsDialog()
await w(200)
const opts = [...document.querySelectorAll('.dlg select option')].map(x => x.value)
o.options = ['body', 'headings', 'h:1', 'h:2', 'st:source'].every(v => opts.includes(v))
;[...document.querySelectorAll('.dlg button')].find(b => b.textContent === 'ביטול')?.click()
C.applyColumns({ cols: 3, scope: 'st:source' })
await w(200)
o.source = [app.meta.styles.para.source.cols, cf(3), cf(4), app.view.state.doc.child(3).attrs.cols]
C.applyColumns({ cols: 1, scope: 'h:2' })
await w(100)
o.h2 = [cf(1), cf(0)]
C.applyColumns({ cols: 1, scope: 'headings' })
await w(100)
o.headings = Object.values(app.meta.styles.heading).every(s => s.cols === 1)
C.applyColumns({ cols: 3, scope: 'body' })
await w(100)
o.body = cf(2)
o.errors = app.errors.length
return o
