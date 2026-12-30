const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { openNoteViews } = await import('ky/src/editor/notes.js')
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
const log = []
runCommand('note:s1')
log.push(['0', openNoteViews().length, v.state.selection.constructor.name])
await w(50)
log.push(['50', openNoteViews().length, v.state.selection.constructor.name, document.activeElement.className])
await w(500)
log.push(['550', openNoteViews().length, v.state.selection.constructor.name, document.activeElement.className])
return log
