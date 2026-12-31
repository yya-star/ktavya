// כתיבה על הדף: רווח בסוף פסקה מזיז את הסמן, גם אחרי ציון של ביאור, והעמוד עצמו לא משתנה
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const v = app.view
const P = (id, ...c) => S.nodes.paragraph.create({ id }, c)
const note = S.nodes.note.create({ id: 'spn', sys: 's1' }, S.text('הערה'))
v.dispatch(
  v.state.tr.replaceWith(0, v.state.doc.content.size, [
    P('sp1', S.text('אלף בית גימל')),
    P('sp2', S.text('דלת הא ואו'), note),
    P('sp3', S.text('זין חית'))
  ])
)
runCommand('view_onpage')
await wait(2500)
const endOf = id => {
  let at = -1
  v.state.doc.descendants((n, pos) => {
    if (n.attrs.id === id) at = pos + n.nodeSize - 1
  })
  return at
}
const caret = () => {
  const c = document.querySelector('.op-caret')
  return c.style.display === 'none' ? null : c.getBoundingClientRect()
}
const html = () => document.querySelector('.pages-wrap .flow-piece [data-bid="sp3"]').innerHTML
for (const id of ['sp1', 'sp2']) {
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, endOf(id))))
  v.focus()
  await wait(500)
  const seen = [caret()]
  for (const text of [' ', ' ', 'ט']) {
    v.dispatch(v.state.tr.insertText(text))
    await wait(1800)
    seen.push(caret())
  }
  const [end, one, two, letter] = seen
  o[id] = seen.every(Boolean)
    ? {
        // רווח מזיז את הסמן שמאלה באותה שורה; רווח שני לא, כי בעמוד הם מוצגים כאחד; אות ממשיכה משם
        space: one.left < end.left - 1 && Math.abs(one.top - end.top) < 4,
        second: Math.abs(two.left - one.left) < 1,
        letter: letter.left < one.left - 1,
        // הסמן עמד במקום שבו האות הופיעה
        jump: one.left - letter.left < 20
      }
    : seen.map(Boolean)
}
const before = html()
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, endOf('sp3'))))
v.focus()
await wait(500)
o.pageSame = html() === before
return o
