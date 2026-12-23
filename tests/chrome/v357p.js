// העתקה והדבקה: ביאורים באותו חיבור ובין חיבורים, ועיצוב בהדבקה מ־Word
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const mk = (title, prefix = '') => {
  const meta = newDocMeta(title)
  for (const s of meta.systems) s.id = prefix + s.id
  const foot = meta.systems.find(s => s.role !== 'side').id
  const note = S.nodes.note.create({ id: newId('n'), sys: foot }, S.text('הערה'))
  const doc = S.nodes.doc.create(null, [
    S.nodes.paragraph.create({ id: newId() }, [S.text('אבג'), note, S.text('דהו')]),
    S.nodes.paragraph.create({ id: newId() }, [S.text('סוף')])
  ])
  return { doc, meta }
}
// ביאור שסוג ההערה שלו לא קיים בחיבור – לא מוצג באף מדור
const notes = () => {
  const r = []
  app.view.state.doc.descendants(n => {
    if (n.type.name === 'note')
      r.push(n.textContent + (app.meta.systems.some(s => s.id === n.attrs.sys) ? '' : ' (סוג לא מוכר)'))
  })
  return r
}
const copy = () => {
  const v = app.view
  const p = v.state.doc.child(0)
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1, 1 + p.content.size)))
  const { dom, text } = v.serializeForClipboard(v.state.selection.content())
  return { html: dom.innerHTML, text }
}
const paste = ({ html, text }) => {
  const v = app.view
  const end = v.state.doc.content.size - 1
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, end)))
  const dt = new DataTransfer()
  dt.setData('text/html', html)
  dt.setData('text/plain', text)
  v.pasteHTML(html, new ClipboardEvent('paste', { clipboardData: dt }))
}
const a = mk('א')
F.addTab(F.makeTab(a.doc, a.meta))
await w(400)
const clip = copy()
const o = { htmlHasNote: clip.html.includes('ky-note') }
paste(clip)
await w(100)
o.same = notes()
// חיבור אחר, שמזהי סוגי ההערות בו שונים
const b = mk('ב', 'x')
F.addTab(F.makeTab(b.doc, b.meta))
await w(400)
paste(clip)
await w(100)
o.other = notes()
// הדבקה מ־Word עם "שמירת העיצוב המקורי": הגופן והגודל של העברית (mso-bidi-*) והדגשת הרקע נשמרים
app.meta.settings.pasteMode = 'keep'
const word =
  '<p class=MsoNormal dir=RTL><span lang=HE style=\'font-family:"Times New Roman",serif;mso-bidi-font-family:David;' +
  "font-size:12.0pt;mso-bidi-font-size:16.0pt;background:yellow'>מילה</span></p>"
paste({ html: word, text: 'מילה' })
await w(100)
const marks = {}
app.view.state.doc.descendants(n => {
  if (n.isText && n.text.includes('מילה')) for (const m of n.marks) marks[m.type.name] = m.attrs
})
o.keepWord = marks
// "התאמה לעיצוב היעד" – בלי העיצוב
app.meta.settings.pasteMode = 'match'
paste({ html: word.replace('מילה', 'תיבה'), text: 'תיבה' })
await w(100)
const plain = []
app.view.state.doc.descendants(n => {
  if (n.isText && n.text.includes('תיבה')) plain.push(...n.marks.map(m => m.type.name))
})
o.matchWord = plain
document.querySelector('.paste-menu, .pastemenu')?.remove()
return o
