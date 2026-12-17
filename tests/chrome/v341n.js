// (1) קיצור באמצע מילה ← חזרה בקיצור: הסמן אחרי המילה (אחרי הציון); (2) כותרת התיבה בלי "גוף החיבור";
// (3) שם ההערות נערך מכותרת התיבה (Enter שומר, השם חל על המערכת)
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { emptyDoc } = await import('ky/src/io/fileops/tabs.js')
const { runCommand } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
const { switchNoteOpen } = await import('ky/src/ui/shell/docview.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
F.addTab(F.makeTab(emptyDoc(), newDocMeta()))
await w(300)
app.ui.writeLayout('flow')
switchNoteOpen('popup', true)
await w(200)
const v = app.view
v.focus()
v.dispatch(v.state.tr.insertText('שלום עולם', 1))
await w(50)
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3))) // באמצע "שלום"
const sys = app.meta.systems.find(s => s.key === 'Mod-1')
runCommand('note:' + sys.id)
await w(300)
const o = {}
const head = document.querySelector('.note-pop .np-sys')
o.head = head?.textContent
app.activeInner.innerView.dispatch(app.activeInner.innerView.state.tr.insertText('ביאור'))
await w(100)
// (3) שינוי השם מהכותרת
const nameEl = head.querySelector('.sys-name-edit')
nameEl.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
await w(50)
o.editing = nameEl.isContentEditable
nameEl.textContent = 'הערות שלי'
nameEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
await w(200)
o.renamed = app.sys(sys.id).name
o.focusBack = app.activeInner?.innerView?.hasFocus() ?? false
// (1) חזרה בקיצור
runCommand('note:' + sys.id)
await w(300)
const $p = v.state.selection.$from
o.afterMarker = $p.nodeBefore?.type.name === 'note'
o.textBefore = v.state.doc.textBetween(1, $p.pos, '', '|')
return o
