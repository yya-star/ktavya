// מספור הכותרות ועיצובן ככפתור שפותח חלונית קטנה: הפקדים עצמם רחבים מדי לרצועה, ובלעדיהם הקבוצה כולה מתקפלת.
import { el } from '../../../util.js'
import { runCommand } from '../../../commands.js'
import { placeFloating } from '../../float.js'
import { closeMenu } from '../../dom.js'

let close = () => {}

function openPanel(button, content) {
  close()
  closeMenu()
  const panel = el('div', { class: 'ribbon-panel', role: 'group', 'aria-label': button.textContent }, content)
  const outside = e => {
    if (!panel.contains(e.target) && !button.contains(e.target) && !e.target.closest?.('.menu, .dlg-back')) close()
  }
  const escape = e => {
    if (e.key !== 'Escape' || document.querySelector('.dlg-back')) return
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

/** @param {'hnum'|'hgallery'} kind @param {(kind: string) => HTMLElement} widget בונה את הפקד המלא */
export function headingButton(kind, widget) {
  const numbering = kind === 'hnum'
  const button = el(
    'button',
    {
      type: 'button',
      class: 'rb lblb has-menu',
      title: numbering ? 'מספור כותרות לפי רמה' : 'מסגרת, קו או קישוט לכותרת',
      'aria-expanded': 'false',
      'data-panel': kind
    },
    el('span', { class: 'ic-s' }, numbering ? 'א.1' : '❦'),
    el('span', { class: 'lbl' }, numbering ? 'מספור ▾' : 'עיצוב ▾')
  )
  button.onmousedown = e => e.preventDefault()
  button.onclick = () => {
    if (button.getAttribute('aria-expanded') === 'true') return close()
    const parts = [widget(kind)]
    if (!numbering)
      parts.push(
        el(
          'button',
          {
            type: 'button',
            class: 'rb lblb',
            'data-cmd': 'heading_gallery',
            onclick: () => (close(), runCommand('heading_gallery'))
          },
          'כל העיצובים…'
        )
      )
    openPanel(button, parts)
  }
  return button
}
