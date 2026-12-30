// "צבע עמוד" בלשונית העיצוב: רשימת צבעים, בחירה אם להדפיס, וחלון לצבע אחר
import { docState } from '../../../ctx/doc.js'
import { applyDecor } from '../../../commands/pagedecor.js'
import { decorOf } from '../../../doc/pagedecor.js'
import { el } from '../../../util.js'
import { commandMenuItem } from '../../commandmenu.js'
import { DECOR_ICONS } from '../../decoricons.js'
import { menu } from '../../dom.js'
import { swatches } from '../../swatches.js'

/** בוחר צבע ומשאיר את הבחירה אם להדפיס אותו @param {string} c */
export const paintPage = c => applyDecor('color', { c, print: !!decorOf(docState.meta).color?.print })

export function pageColorButton() {
  const button = el(
    'button',
    {
      type: 'button',
      class: 'rb big has-menu',
      title: 'צבע עמוד',
      'aria-haspopup': 'menu',
      'data-tool': 'pagecolor',
      onmousedown: e => e.preventDefault()
    },
    el('span', { class: 'ic', html: DECOR_ICONS.color }),
    el('span', { class: 'lbl' }, 'צבע עמוד ▾')
  )
  button.onclick = () => {
    const now = decorOf(docState.meta).color
    menu(button, [
      ...swatches.map(([color, label]) => ({
        color,
        label,
        swatch: true,
        checked: now?.c === color,
        run: () => paintPage(color)
      })),
      '-',
      { label: 'ללא צבע', disabled: !now, run: () => applyDecor('color', null) },
      commandMenuItem('page_color_print'),
      commandMenuItem('page_color', { label: 'צבעים נוספים…' })
    ])
  }
  return button
}
