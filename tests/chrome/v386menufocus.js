const { dialog, menu, closeMenu } = await import('ky/src/ui/dom.js')
const wait = (ms = 60) => new Promise(resolve => setTimeout(resolve, ms))
const q = s => document.querySelector(s)
const key = (target, k) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const root = () => q('.menu:not(.msub)')
const sub = () => q('.menu.msub')
const items = [
  { label: 'פעולה ראשונה', run: () => {} },
  { label: 'פעולות נוספות', sub: [{ label: 'פעולת משנה', run: () => {} }] },
  { label: 'פעולה אחרונה', run: () => {} }
]
const anchor = document.createElement('button')
document.body.append(anchor)
const out = {}
let dlg
try {
  anchor.focus()
  menu(anchor, items)
  const parent = root().querySelector('.has-sub')
  parent.dispatchEvent(new MouseEvent('mouseenter'))
  await wait(280)
  key(document.activeElement, 'Escape')
  out.hoverEscape = !!root() && !sub() && document.activeElement === parent
  closeMenu()

  anchor.focus()
  menu(anchor, items)
  const viaClick = root().querySelector('.has-sub')
  viaClick.click()
  out.clickFocus = !!sub()?.contains(document.activeElement)
  key(document.activeElement, 'Escape')
  out.clickEscape = !!root() && !sub() && document.activeElement === viaClick
  closeMenu()

  anchor.focus()
  menu(anchor, items)
  const viaHover = root().querySelector('.has-sub')
  viaHover.dispatchEvent(new MouseEvent('mouseenter'))
  await wait(280)
  viaHover.focus()
  key(viaHover, 'ArrowDown')
  out.moveCloses = !sub() && document.activeElement.textContent === 'פעולה אחרונה'
  closeMenu()

  const button = document.createElement('button')
  button.textContent = 'פתח תפריט'
  dlg = dialog({ title: 'הגדרות', body: button, focus: button })
  await wait()
  menu(button, items)
  await wait()
  const bounds = root().getBoundingClientRect()
  out.dialogVisible = root().contains(document.elementFromPoint(bounds.left + 10, bounds.top + 10))
  key(document.activeElement, 'Escape')
  out.dialogEscape = dlg.box.isConnected && !root() && document.activeElement === button
  closeMenu()
  if (!dlg.box.isConnected) dlg = dialog({ title: 'הגדרות', body: button, focus: button })
  await wait()
  menu(button, items)
  const before = document.activeElement
  const defaultAllowed = key(before, 'Tab')
  out.dialogTab = !defaultAllowed && dlg.box.isConnected && !root() && document.activeElement === button
  closeMenu()
  key(button, 'Escape')
  out.dismissDialog = !dlg.box.isConnected
  dlg = dialog({ title: 'הגדרות', body: button, focus: button })
  await wait()
  menu(button, items)
  dlg.close()
  out.noOrphan = !root() && !dlg.box.isConnected
} finally {
  closeMenu()
  dlg?.close()
  anchor.remove()
}
return out
