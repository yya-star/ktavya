const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
const e = example('writing')
e.meta.settings.keepNotesOpen = false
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
const opened = !!document.querySelector('.note-pop .note-editor')
document.execCommand('insertText', false, 'טקסט')
await w(300)
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3)))
v.focus()
await w(400)
return { opened, closedOff: !document.querySelector('.note-pop .note-editor') }
