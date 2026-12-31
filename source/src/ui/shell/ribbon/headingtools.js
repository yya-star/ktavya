// מספור הכותרות ועיצובן ככפתור שפותח חלונית קטנה: הפקדים עצמם רחבים מדי לרצועה, ובלעדיהם הקבוצה כולה מתקפלת.
import { el } from '../../../util.js'
import { runCommand } from '../../../commands.js'
import { headPanel } from '../../looks/headgallery.js'
import { closePanel, openPanel } from './panel.js'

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
    if (button.getAttribute('aria-expanded') === 'true') return closePanel()
    const parts = [numbering ? widget(kind) : headPanel(closePanel)]
    if (!numbering)
      parts.push(
        el(
          'button',
          {
            type: 'button',
            class: 'rb lblb',
            'data-cmd': 'heading_gallery',
            onclick: () => (closePanel(), runCommand('heading_gallery'))
          },
          'כל העיצובים…'
        )
      )
    openPanel(button, parts)
  }
  return button
}
