// חלונית קטנה מתחת לכפתור ברצועה. אחת פתוחה בכל רגע; נסגרת בלחיצה בחוץ וב־Esc.
import { el } from '../../../util.js'
import { placeFloating } from '../../float.js'
import { closeMenu } from '../../dom.js'

let close = () => {}
export const closePanel = () => close()

export function openPanel(button, content, label = button.textContent) {
  close()
  closeMenu()
  const panel = el('div', { class: 'ribbon-panel', role: 'group', 'aria-label': label }, content)
  const outside = e => {
    if (!panel.contains(e.target) && !button.contains(e.target) && !e.target.closest?.('.menu, .dlg-back')) close()
  }
  const escape = e => {
    if (e.key !== 'Escape' || document.querySelector('.dlg-back, .menu')) return
    e.preventDefault()
    e.stopPropagation()
    close()
    button.focus()
  }
  close = () => {
    panel.remove()
    button.setAttribute('aria-expanded', 'false')
    document.removeEventListener('mousedown', outside, true)
    document.removeEventListener('keydown', escape, true)
    close = () => {}
  }
  document.body.append(panel)
  button.setAttribute('aria-expanded', 'true')
  placeFloating(button, panel)
  document.addEventListener('mousedown', outside, true)
  document.addEventListener('keydown', escape, true)
}
