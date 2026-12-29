const { app } = await import('ky/src/ctx.js')
await app.file.newDoc('plain')
const { editNameField } = await import('ky/src/editor/notes/rename.js')
const committed = [],
  finished = []
const span = document.createElement('span')
document.body.append(span)
span.textContent = 'original'
for (const [text, key] of [
  ['cancelled', 'Escape'],
  ['  first   name ', 'Enter'],
  ['  ', 'Enter'],
  ['second', null]
]) {
  editNameField(
    span,
    t => committed.push(t),
    save => finished.push(save)
  )
  span.textContent = text
  if (key) span.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  span.blur()
}
const closed = !span.isContentEditable && !span.classList.contains('editing')
span.remove()
return { committed, finished, closed }
