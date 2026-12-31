// ניקוי טקסט: רווחים בתחילת פסקה ובסופה, ופסקאות ריקות כפולות (פסקה ריקה אחת נשארת; פסקה עם מעבר עמוד לא נמחקת)
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { TextTools } = await import('ky/src/ui/styles/texttools.js')
const P = (t, a) => S.nodes.paragraph.create(a || null, t ? S.text(t) : null)
const doc = S.nodes.doc.create(null, [
  P('  פתיחה עם רווחים  '),
  P(),
  P(),
  P(),
  P('אמצע'),
  P(),
  P('אחרי ריקה אחת\u00a0'),
  P(),
  P(null, { breakBefore: 'page' }),
  P('סוף')
])
F.addTab(F.makeTab(doc, newDocMeta('ניקוי')))
await w(300)
const n = TextTools.apply(app.view, ['edges', 'emptyparas'], { notes: true })
const paras = []
app.view.state.doc.forEach(p => paras.push(p.textContent || (p.attrs.breakBefore ? '[מעבר]' : '[ריקה]')))
const o = { changes: n, paras }
const { undo } = await import('prosemirror-history')
undo(app.view.state, app.view.dispatch)
o.undoRestored = app.view.state.doc.childCount === 10
return o
