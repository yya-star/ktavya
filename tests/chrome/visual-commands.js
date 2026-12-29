// גלילה ללא שינוי בחירה, חזרה מהתוצאה האחרונה וכיבוי המראה בלבד.
const { app } = await import('ky/src/ctx.js')
const { openPalette } = await import('ky/src/ui/shell/palette.js')
const wait = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
const get = selector => document.querySelector('.palette ' + selector)
const key = (key, ctrlKey = false) =>
  get('input').dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true, cancelable: true }))
const out = {}
const prev = { ...app.prefs }
try {
  app.prefs.uxNavigation = true
  app.prefs.visualCommands = true
  const { doc, selection } = app.view.state
  openPalette()
  await wait()
  const list = get('.pl-list')
  const count = parseInt(get('.pl-count').textContent, 10)
  const rows = () => list.querySelectorAll('.pl-item').length
  out.initial = count > 80 && rows() === 80
  for (let i = 0; rows() < count && i < Math.ceil(count / 80); i++) {
    list.scrollTop = list.scrollHeight
    await wait()
  }
  out.complete = !!get('#command-80') && !!get('#command-' + (count - 1)) && rows() === count
  out.stable = get('.hl').id === 'command-0'
  key('End', true)
  await wait()
  const first = list.firstElementChild
  list.scrollTop = 0
  const top = first.getBoundingClientRect().top
  await wait()
  out.reverse = rows() > 80 && Math.abs(first.getBoundingClientRect().top - top) < 2
  out.last = get('.hl').id === 'command-' + (count - 1)
  const input = get('input')
  input.value = 'מחיקת קישור'
  input.dispatchEvent(new Event('input'))
  out.details = !!get('.pl-details .pl-path')?.getClientRects().length && !!get('.hl .ux-show')
  key('Escape')
  app.prefs.visualCommands = false
  openPalette()
  out.legacy = !get('.pl-details') && !!get('.hl .pl-path')
  key('Escape')
  out.unchanged = app.view.state.doc.eq(doc) && app.view.state.selection.eq(selection)
} finally {
  if (get('input')) key('Escape')
  Object.assign(app.prefs, prev)
}
return out
