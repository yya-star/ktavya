const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
const e = example('writing')
addTab(makeTab(e.doc, e.meta))
app.ui.setView('write')
await w(500)
const v = app.view
let pos = null
v.state.doc.descendants((n, p) => {
  if (pos == null && n.type.name === 'paragraph' && n.textContent.length > 40) {
    pos = p + 10
  }
})
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos)))
v.focus()
await w(200)
runCommand('note:s1')
await w(500)
const opened = !!document.querySelector('.flow-note-editor .note-editor, .note-pop .note-editor')
document.execCommand('insertText', false, 'טקסט בביאור')
await w(300)
// click back into body text
const p = document.querySelector('.paper p')
const r = p.getBoundingClientRect()
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3)))
v.focus()
await w(400)
const stillOpen = !!document.querySelector('.note-pop .note-editor')
const txt = document.querySelector('.note-pop .note-editor')?.textContent
// Esc from note closes
document.querySelector('.note-pop .note-editor')?.focus()
await w(100)
document
  .querySelector('.note-pop .note-editor')
  ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
await w(300)
const closed = !document.querySelector('.note-pop .note-editor')
// with setting off
app.meta.settings.keepNotesOpen = false
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos + 40)))
v.focus()
await w(100)
runCommand('note:s1')
await w(400)
const o2 = !!document.querySelector('.note-pop .note-editor')
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3)))
v.focus()
await w(400)
const closedOff = !document.querySelector('.note-pop .note-editor')
return { opened, stillOpen, txt, closed, o2, closedOff }
