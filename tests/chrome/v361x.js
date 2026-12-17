// "כתיבה בעיצוב קבוע": הטקסט החדש לא מקבל את העיצוב של הטקסט שליד; שינוי עיצוב מפורש מחליף את הקבוע; כיבוי מחזיר
const { app } = await import('ky/src/ctx.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { TextSelection } = await import('prosemirror-state')
const { commands } = await import('ky/src/commands.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const M = schema.marks
addTab(
  makeTab(
    schema.nodes.doc.create(null, [
      schema.nodes.paragraph.create({ id: 'a' }, [schema.text('שלום '), schema.text('עולם', [M.bold.create()])])
    ]),
    newDocMeta('עיצוב קבוע')
  )
)
await w(300)
const v = app.view
const at = pos => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos)))
const type = t => v.dispatch(v.state.tr.insertText(t))
const end = () => v.state.doc.firstChild.content.size + 1
const runs = () => {
  const out = []
  v.state.doc.descendants(n => {
    if (n.isText) out.push(n.marks.map(m => m.type.name).join('+') + ':' + n.text)
  })
  return out
}
const r = {}
at(2) // בתוך "שלום" – בלי עיצוב
commands.get('fixed_format').run()
r.active = commands.get('fixed_format').active()
at(end()) // אחרי "עולם" המודגש
type('א')
r.afterBold = runs()
// שינוי מפורש: כתב רש״י – הופך לעיצוב הקבוע
v.dispatch(v.state.tr.setStoredMarks([M.rashi.create()]))
at(end())
type('ב')
r.rashi = runs()
commands.get('fixed_format').run()
r.offActive = commands.get('fixed_format').active()
at(end())
type('ג')
r.off = runs()
return r
