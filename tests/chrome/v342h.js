// כותרות צד – ברירת המחדל בימין; "רוחב השוליים" בחלון כותרות הצד (שוליים רחבים = יותר מילים בשורה); ביטול מחזיר.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const NL = await import('ky/src/doc/notelook.js')
const { layoutDocument } = await import('ky/src/layout/engine/api.js')
const N = S.nodes,
  o = {}
const meta = M.newDocMeta('כותרות צד')
meta.settings.printLayout = false
const side = meta.systems.find(s => s.role === 'side').id,
  kids = []
for (let i = 0; i < 6; i++)
  kids.push(
    N.paragraph.create({ id: 'q' + i }, [
      N.note.create({ id: 'sh' + i, sys: side }, S.text('כותרת צד ארוכה למדי שיש בה כמה וכמה מילים ' + i)),
      S.text('טקסט ארוך של פסקה. '.repeat(45))
    ])
  )
F.addTab(F.makeTab(N.doc.create(null, kids), meta))
await w(800)
o.defSide = NL.sideConf(app.meta).side
o.firstPlace = NL.SIDE_PLACES[0][0]
o.keys = [
  NL.sideMarginKeys('right', false),
  NL.sideMarginKeys('left', false),
  NL.sideMarginKeys('right', true),
  NL.sideMarginKeys('outer', true)
].map(k => k.join('+'))
const lay = async () => {
  const d = document.createElement('div')
  document.body.append(d)
  const r = await layoutDocument(app.view.state.doc, app.meta, app.pv.measureRoot, d, {})
  const out = r.pages.map(pg => {
    const m = pg.querySelector('.flow-margin')
    return { side: m?.dataset.side, w: Math.round(m?.getBoundingClientRect().width || 0) }
  })
  d.remove()
  return out
}
const before = await lay()
o.allRight = before.every(p => !p.side || p.side === 'r')
// החלון: שוליים ל־30 מ"מ → השוליים רחבים יותר
const { sideHeadsDialog } = await import('ky/src/ui/notes/sideheads.js')
sideHeadsDialog('side')
await w(200)
const inp = document.querySelector('input[aria-label="רוחב השוליים של כותרות הצד"]')
o.row = !!inp
const in0 = app.meta.layout.page.inner
inp.value = '30'
inp.dispatchEvent(new Event('change'))
await w(100)
o.set = [app.meta.layout.page.inner, app.meta.layout.page.outer]
const after = await lay()
o.wider = (after.find(p => p.side)?.w || 0) > (before.find(p => p.side)?.w || 0)
;[...document.querySelectorAll('.dlg button')].find(b => b.textContent === 'ביטול')?.click()
await w(100)
o.cancelRestores = app.meta.layout.page.inner === in0
o.errors = app.errors.length
return o
