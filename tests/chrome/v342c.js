// בודק עקביות (doc/consistency.js) – הפניה ליעד שנמחק, גרשיים/גרש בשתי צורות, רווח כפול ולפני פיסוק; התיקון שומר עיצוב.
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const M = await import('ky/src/doc/model.js')
const { newId } = await import('ky/src/util.js')
const { consistency, applyEdits } = await import('ky/src/doc/consistency.js')
const { EditorState } = await import('prosemirror-state')
const b = S.marks.bold.create()
const p = (...c) => S.nodes.paragraph.create({ id: newId() }, c)
const doc = S.nodes.doc.create(null, [
  p(S.text('אמר רש"י כך, ורש״י שם  כתב ,וגם הרמב״ם')),
  p(
    S.text("ר' יוחנן ור׳ שמעון "),
    S.text('ורש"י', [b]),
    S.text(' סוף'),
    S.nodes.xref.create({ to: 'gone', cache: 'סעיף ז' })
  )
])
const meta = M.newDocMeta('עקביות')
const f = consistency(doc, meta)
const o = { msgs: f.map(x => x.msg) }
let st = EditorState.create({ doc })
for (const x of f.filter(x => x.edits)) {
  const cur = consistency(st.doc, meta).find(y => y.msg.slice(0, 8) === x.msg.slice(0, 8))
  if (cur) st = st.apply(applyEdits(st.tr, cur.edits))
}
o.after = st.doc.textContent
o.left = consistency(st.doc, meta).map(x => x.msg)
let bold = ''
st.doc.descendants(n => {
  if (n.isText && n.marks.some(m => m.type.name === 'bold')) bold += n.text
})
o.boldKept = bold
// מופיע ב"בדיקה לפני הדפסה"
const P = await import('ky/src/ui/pages/preflight.js')
const F = await import('ky/src/io/fileops.js')
F.addTab(F.makeTab(doc, meta))
await new Promise(r => setTimeout(r, 800))
o.inPreflight = (await P.collect()).filter(i => i.kind === 'עקביות').length
o.errors = app.errors.length
return o
