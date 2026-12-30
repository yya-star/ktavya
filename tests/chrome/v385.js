const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { layoutToRecord, checkRecord } = await import('ky/src/doc/mylayout.js')
const { makeDraft } = await import('ky/src/ui/dialogs/layoutmaker/draft.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const ex = example('mb-right')
addTab(makeTab(ex.doc, ex.meta))
await wait(600)
const o = {}
const d = makeDraft(app.meta)
d.start('sa')
d.undo()
o.cleanUndo = !d.changed()
d.redo()
o.cleanRedo = !d.changed()
const rec = layoutToRecord(app.meta, 'דוגמה')
rec.layout.marks = { sideHead: { side: 'left' }, sideHeadOdd: { constructor: 'x', look: 'box', toString: 1 } }
o.filtered = Object.keys(checkRecord(rec).layout.marks.sideHeadOdd).join() === 'look'
runCommand('layout_maker')
await wait(200)
const q = s => document.querySelector('.maker-dlg ' + s)
const button = text => [...q('.lm-bar').querySelectorAll('button')].find(b => b.textContent.includes(text))
q('[data-topic=save]').click()
const input = () => q('.lm-topic input[type=text]')
const before = input().value
for (const value of ['ט', 'טיוטה']) {
  input().value = value
  input().dispatchEvent(new Event('input'))
}
button('ביטול שינוי').click()
o.undoName = input().value === before
button('חזרה').click()
o.redoName = input().value === 'טיוטה'
q('.dlg-x').click()
await wait(150)
o.ask = !!document.querySelector('.dlg.small')
return o
