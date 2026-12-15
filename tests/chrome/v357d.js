// מחיקה ליד ציון: ביאור נמחק ב־Backspace (אחריו) וב־Delete (לפניו), כותרת צד לא נמחקת – נמחק התו שלידה.
// Backspace בכותרת ריקה – הכותרת הופכת לפסקה רגילה
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { editingKeys } = await import('ky/src/commands/keys.js')
const { TextSelection } = await import('prosemirror-state')
const meta = newDocMeta('מחיקה')
const foot = meta.systems.find(s => s.role !== 'side').id
const side = meta.systems.find(s => s.role === 'side')?.id
const note = sys => S.nodes.note.create({ id: newId('n'), sys }, S.text('הערה'))
const build = () =>
  S.nodes.doc.create(null, [
    S.nodes.heading.create({ id: newId(), level: 2 }),
    S.nodes.paragraph.create({ id: newId() }, [S.text('אבג'), note(foot), S.text('דהו'), note(side), S.text('זחט')])
  ])
F.addTab(F.makeTab(build(), meta))
await w(500)
const keys = editingKeys()
const v = app.view
const reset = () => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, build().content))
const notePos = sys => {
  let at = -1
  v.state.doc.descendants((n, pos) => {
    if (n.type.name === 'note' && n.attrs.sys === sys) at = pos
  })
  return at
}
const at = p => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, p)))
const text = () => v.state.doc.child(1).textContent
const count = () => {
  let n = 0
  v.state.doc.descendants(x => {
    if (x.type.name === 'note') n++
  })
  return n
}
const press = k => keys[k](v.state, v.dispatch, v)
const o = { defaultMode: meta.settings.backspaceMarker }
// Backspace מיד אחרי ציון של ביאור
reset()
at(notePos(foot) + v.state.doc.nodeAt(notePos(foot)).nodeSize)
press('Backspace')
o.backspaceNote = { notes: count(), text: text() }
// Delete מיד לפני ציון של ביאור
reset()
at(notePos(foot))
press('Delete')
o.deleteNote = { notes: count(), text: text() }
// כותרת צד: Backspace אחריה מוחק את התו שלפניה, Delete לפניה מוחק את התו שאחריה
reset()
at(notePos(side) + v.state.doc.nodeAt(notePos(side)).nodeSize)
press('Backspace')
o.backspaceSide = { notes: count(), text: text() }
reset()
at(notePos(side))
press('Delete')
o.deleteSide = { notes: count(), text: text() }
// ההגדרה הישנה: מוחקים את התו
meta.settings.backspaceMarker = 'char'
reset()
at(notePos(foot) + v.state.doc.nodeAt(notePos(foot)).nodeSize)
press('Backspace')
o.charMode = { notes: count(), text: text() }
meta.settings.backspaceMarker = 'note'
// כותרת ריקה
reset()
at(1)
o.emptyHeading = { handled: press('Backspace'), type: v.state.doc.child(0).type.name }
return o
