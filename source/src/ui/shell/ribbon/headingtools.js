// מספור הכותרות ועיצובן ככפתור שפותח חלונית קטנה: הפקדים עצמם רחבים מדי לרצועה, ובלעדיהם הקבוצה כולה מתקפלת.
import { el } from '../../../util.js'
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
    openPanel(button, numbering ? widget(kind) : headPanel(closePanel))
  }
  return button
}

/** פותח את חלונית העיצובים מהפקודה (F2): ליד הכפתור שלה ברצועה, ואם הוא לא מוצג – ליד הלשונית */
export function openHeadPanel() {
  const seen = sel =>
      [.../** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll(sel))].find(e => e.offsetWidth),
    button = seen('[data-panel="hgallery"]')
  if (button) return button.getAttribute('aria-expanded') === 'true' || button.click()
  const by = seen('.hgal') || seen('.rtab.on, [role="tab"][aria-selected="true"]')
  if (by) openPanel(by, headPanel(closePanel), 'עיצוב הכותרת')
}
