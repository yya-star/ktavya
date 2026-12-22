// חלונית צד בגודל משתנה, כפתורי ביאורים בצד ימין, חיפוש והחלפה בכפתור אחד
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const out = {}
const pane = document.querySelector('.outline'),
  rz = document.querySelector('.side-resizer')
out.w0 = pane.getBoundingClientRect().width
const rb = rz.getBoundingClientRect()
rz.dispatchEvent(new PointerEvent('pointerdown', { clientX: rb.x + 2, clientY: 300, pointerId: 1, bubbles: true }))
rz.setPointerCapture = () => {}
rz.hasPointerCapture = () => true
rz.dispatchEvent(new PointerEvent('pointermove', { clientX: rb.x - 120, clientY: 300, pointerId: 1, bubbles: true }))
rz.dispatchEvent(new PointerEvent('pointerup', { clientX: rb.x - 120, clientY: 300, pointerId: 1, bubbles: true }))
await wait(300)
out.wDrag = pane.getBoundingClientRect().width
out.saved = app.prefs.sideWidth
rz.dispatchEvent(new PointerEvent('pointerdown', { clientX: rb.x - 120, clientY: 300, pointerId: 1, bubbles: true }))
rz.dispatchEvent(new PointerEvent('pointermove', { clientX: rb.x + 900, clientY: 300, pointerId: 1, bubbles: true }))
rz.dispatchEvent(new PointerEvent('pointerup', { clientX: rb.x + 900, clientY: 300, pointerId: 1, bubbles: true }))
await wait(300)
out.wMin = pane.getBoundingClientRect().width
rz.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
await wait(300)
out.wKey = pane.getBoundingClientRect().width
rz.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
await wait(300)
out.wReset = pane.getBoundingClientRect().width
out.savedReset = app.prefs.sideWidth
app.prefs.sideWidth = null
// ביאורים בצד ימין
const groups = () => [...document.querySelectorAll('.rgroup')].map(g => g.dataset.g)
out.home0 = groups()
runCommand('notes_side')
await wait(100)
out.homeRight = groups()
out.notesX = document.querySelector('.rgroup[data-g=h_notes]').getBoundingClientRect().right
runCommand('notes_side')
await wait(100)
out.homeBack = groups().at(-1)
// חיפוש
app.prefs.ribbonTab = 'review'
app.emit('ribbon')
await wait(100)
out.findBtns = [...document.querySelectorAll('.rgroup[data-g=r_find] button')].map(b => b.textContent)
const { TextSelection } = await import('prosemirror-state')
runCommand('find')
await wait(200)
const fb = document.querySelector('.findbar'),
  q = fb.querySelector('input'),
  r = fb.querySelectorAll('input')[1]
q.value = 'חדש'
q.dispatchEvent(new Event('input'))
await wait(300)
out.rowHidden = fb.querySelector('.ftoggle').getAttribute('aria-expanded')
fb.querySelector('.ftoggle').click()
await wait(100)
out.afterToggle = [fb.querySelector('.ftoggle').getAttribute('aria-expanded'), q.value, document.activeElement === r]
fb.querySelector('.ftoggle').click()
runCommand('replace')
await wait(200)
out.ctrlH = [fb.querySelector('.ftoggle').getAttribute('aria-expanded'), q.value, document.activeElement === r]
runCommand('find')
await wait(200)
out.ctrlFkeeps = [fb.querySelector('.ftoggle').getAttribute('aria-expanded'), q.value]
return out
