// חיפוש בהגדרות מוביל לעריכה במקום להפעלה. ביטול מחזיר גם את הפריסות השמורות.
const { app } = await import('ky/src/ctx.js')
const { openStyleManager } = await import('ky/src/ui/styles/stylemanager.js')
const { commands } = await import('ky/src/commands.js')
const previous = app.prefs.uxSettings
const out = {}
app.prefs.uxSettings = true
const dlg = app.ui.settings('layout')
const one = selector => dlg.box.querySelector(selector)
const all = selector => [...dlg.box.querySelectorAll(selector)]
const search = value => {
  const field = one('.set-search')
  field.value = value
  field.dispatchEvent(new Event('input', { bubbles: true }))
}
const before = JSON.stringify(app.meta.layouts)
one('button.tplcard[data-template="parallel"]').click()
const margins = all('label.l').find(n => n.textContent.startsWith('שוליים (מ'))
const top = margins.nextElementSibling.querySelector('input')
top.value = '49'
top.dispatchEvent(new Event('change', { bubbles: true }))
one('button.tplcard[data-template="mb"]').click()
out.savedMargin = app.meta.layouts.parallel.page.top
search('המילה השנייה')
all('.set-hit')
  .find(n => n.querySelector('b').textContent === 'הזחה מיוחדת')
  .click()
out.option = document.activeElement.getAttribute('aria-label')
search('קיצור שמירה')
const save = commands.get('save')
const run = save.run
let called = false
save.run = () => {
  called = true
}
try {
  all('.set-cmds button')
    .find(n => n.textContent === 'שמירה')
    .click()
  out.shortcut = document.activeElement?.dataset.shortcut
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  out.notExecuted = !called && dlg.box.isConnected
} finally {
  save.run = run
}
one('[data-topic="write"]').click()
all('.settings-sections button')
  .find(n => n.textContent === 'הדפסה ובדיקה')
  .click()
out.printSection = all('label.l')
  .filter(n => !n.closest('.section-excluded'))
  .map(n => n.firstChild.textContent)
one('[data-topic="systems"]').click()
const systems = all('.sys-item')
systems[0].focus()
systems[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
out.keyboard = document.activeElement === systems[1]
all('.dlg-foot button')
  .find(n => n.textContent.includes('ביטול'))
  .click()
await Promise.resolve()
out.rollback = JSON.stringify(app.meta.layouts) === before
openStyleManager('para:body')
const styleSearch = document.querySelector('.style-manager .sm-search')
styleSearch.value = 'no-such-style-345'
styleSearch.dispatchEvent(new Event('input'))
out.hiddenStyle = document.querySelector('.style-manager .sm-count').textContent.includes('מחוץ לתוצאות')
document.querySelector('.style-manager .dlg-x').click()
app.prefs.uxSettings = previous
return out
