const { app } = await import('ky/src/ctx.js')
const { menu, closeMenu } = await import('ky/src/ui/dom.js')
const original = { ...app.prefs }
const target = document.createElement('button')
target.textContent = 'בדיקת תפריט'
target.style.cssText = 'position:fixed;top:30px;right:30px;z-index:4000'
document.body.append(target)
target.focus()
const out = {}
let fired = 0
try {
  app.prefs.visualPopups = false
  app.applyTheme()
  const doc = app.view.state.doc
  const items = [
    { label: 'פעולה בעלת שם ארוך במיוחד שנשארת קריאה גם בחלון צר', key: 'Ctrl+Shift+P', run: () => fired++ },
    '-',
    { label: 'פקודה נוספת', run: () => fired++ }
  ]
  const popup = menu(target, items)
  const first = popup.querySelector('.mi')
  const legacy = getComputedStyle(first).whiteSpace
  app.prefs.visualPopups = true
  app.applyTheme()
  out.wrap = getComputedStyle(first).whiteSpace === 'normal'
  out.keyboard = document.activeElement === first
  first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
  out.down = document.activeElement === popup.querySelectorAll('.mi')[1]
  const last = document.activeElement
  last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  out.chosenOnce = fired === 1 && !popup.isConnected
  out.focusRestored = document.activeElement === target
  const again = menu(target, items)
  app.prefs.visualPopups = false
  app.applyTheme()
  out.reversible = getComputedStyle(again.querySelector('.mi')).whiteSpace === legacy
  out.doc = app.view.state.doc.eq(doc)
} finally {
  closeMenu()
  target.remove()
  Object.assign(app.prefs, original)
  app.applyTheme()
}
return out
