// תיבות הגופן והגודל בלשונית מציגות את הגופן והגודל של המקום שבו הסמן (גם מהסגנון); הקלדת גודל, גם קטן מ־8
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const doc = S.nodes.doc.create(null, [
  S.nodes.paragraph.create({ id: newId(), style: 'source' }, S.text('מקור וציטוט')),
  S.nodes.paragraph.create({ id: newId() }, S.text('גוף רגיל של החיבור'))
])
F.addTab(F.makeTab(doc, M.newDocMeta('גופן')))
app.ui.setView('write')
await w(600)
const v = app.view,
  o = {}
const font = () => document.querySelector('.ribbon select[data-k=font]')?.value
const size = () => document.querySelector('.ribbon [data-k=size]')
const at = async pos => {
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos)))
  await w(400)
}
await at(3)
o.source = [font(), size()?.value]
await at(v.state.doc.child(0).nodeSize + 3)
o.body = [font(), size()?.value]
// הקלדת גודל 7.5 על בחירה
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1, 5)))
await w(300)
const s = size()
s.focus()
s.value = '7.5'
s.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
await w(300)
const mk = v.state.doc.child(0).firstChild.marks.find(m => m.type.name === 'size')
o.typed = mk?.attrs.pt
o.isInput = s.tagName
o.errors = app.errors.length
return o
