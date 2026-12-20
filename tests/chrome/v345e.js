// Enter ממשיך בסגנון הפסקה שבה הסמן: בסוף פסקה, באמצע פסקה, בפסקה ריקה, ובקובץ Word
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const o = {}
async function run(label, word, place, list) {
  const first = S.nodes.paragraph.create({ id: newId(), style: 'seif' }, S.text('אבג דהו זחט'))
  const doc = S.nodes.doc.create(null, [
    list ? S.nodes.ordered_list.create(null, [S.nodes.list_item.create(null, [first])]) : first,
    S.nodes.paragraph.create({ id: newId(), style: 'source' }, S.text('מקור'))
  ])
  const meta = M.newDocMeta(label)
  if (word) meta.word = word
  F.addTab(F.makeTab(doc, meta))
  app.ui.setView('write')
  await w(500)
  const v = app.view
  const pos = (list ? 2 : 0) + (place === 'mid' ? 1 + 4 : 1 + 11)
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos)))
  v.focus()
  const key = k => v.someProp('handleKeyDown', f => f(v, new KeyboardEvent('keydown', { key: k, bubbles: true })))
  key('Enter')
  if (place === 'twice') key('Enter')
  await w(100)
  o[label] = []
  v.state.doc.descendants(n => {
    if (n.isTextblock) o[label].push(n.type.name + ':' + (n.attrs.style || '-'))
  })
}
await run('end', null, 'end')
await run('mid', null, 'mid')
await run('twice', null, 'twice')
await run('list', null, 'end', true)
o.errors = app.errors.length
return o
