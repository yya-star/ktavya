const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const e = example('writing')
addTab(makeTab(e.doc, e.meta))
app.ui.setView('notes')
await new Promise(r => setTimeout(r, 800))
const side = document.querySelector('.desk-body'),
  cards = [...document.querySelectorAll('.desk-card')]
const sysOf = c => c.querySelector('.desk-sys').textContent
const before = cards.map(c => [sysOf(c), c.querySelector('.note-editor').textContent.match(/[אב]\d+/)?.[0]])
// focus first card and Alt+Down
const ed = cards[0].querySelector('.note-editor')
ed.focus()
await new Promise(r => setTimeout(r, 200))
ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }))
await new Promise(r => setTimeout(r, 500))
const after = [...document.querySelectorAll('.desk-card')].map(c => [
  sysOf(c),
  c.querySelector('.note-editor').textContent.match(/[אב]\d+/)?.[0]
])
const sideVisible = getComputedStyle(side).display,
  refs = side.querySelectorAll('.desk-ref').length,
  cur = side.querySelector('.desk-ref.cur')?.dataset.nid
// undo
const { undo } = await import('prosemirror-history')
undo(app.view.state, app.view.dispatch)
await new Promise(r => setTimeout(r, 300))
const undone = [...document.querySelectorAll('.desk-card')].map(
  c => c.querySelector('.note-editor').textContent.match(/[אב]\d+/)?.[0]
)
return {
  sideVisible,
  refs,
  cur: !!cur,
  before: before.slice(0, 4),
  after: after.slice(0, 4),
  undoOk: JSON.stringify(undone) === JSON.stringify(before.map(x => x[1])),
  grip: !!document.querySelector('.desk-grip[draggable=true]')
}
