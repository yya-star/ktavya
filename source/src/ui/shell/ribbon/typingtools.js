// @ts-check
// כפתורי ההקלדה בלשונית "הוספה": "סמל" – חלונית עם הסמלים האחרונים, ו"קטעים מוכנים" – תפריט של הקטעים ששמרתם.
import { el } from '../../../util.js'
import { insertText, runCommand } from '../../../commands.js'
import { allBlocks } from '../../../editor/typing/autotext.js'
import { menu } from '../../dom.js'
import { commandMenuItem } from '../../commandmenu.js'
import { cmdIcon, uiIcon } from '../../icons.js'
import { symbolOf } from '../../symbols/data.js'
import { symbolButton } from '../../symbols/dialog.js'
import { recentSymbols, rememberSymbol } from '../../symbols/recent.js'
import { commands } from '../../../commands.js'
import { closePanel, openPanel } from './panel.js'

const keep = e => e.preventDefault()
export const SYMBOL_ITEMS = ['nbsp', 'nb_hyphen', 'soft_hyphen', 'en_dash', 'em_dash', 'ellipsis', 'unicode_toggle']
const QUICK = 20
const MOST_BLOCKS = 12

const ribbonButton = (attrs, icon, label) =>
  el(
    'button',
    { type: 'button', class: 'rb lblb has-menu', onmousedown: keep, ...attrs },
    el('span', { class: 'ic-s', html: icon }),
    el('span', { class: 'lbl' }, label + ' ▾')
  )

export function symbolsButton() {
  const button = ribbonButton(
    { 'data-tool': 'symbols', title: 'סמל: תווים שאין במקלדת', 'aria-expanded': 'false' },
    cmdIcon(commands.get('symbol')),
    'סמל'
  )
  button.onclick = () => {
    if (button.getAttribute('aria-expanded') === 'true') return closePanel()
    const pick = sym => {
      if (!insertText(sym.ch)) return
      rememberSymbol(sym.ch)
      closePanel()
    }
    const command = (id, label) => {
      const item = commandMenuItem(id)
      return el(
        'button',
        {
          type: 'button',
          class: 'sym-row',
          title: item.title || null,
          'data-cmd': id,
          onmousedown: keep,
          onclick: () => {
            closePanel()
            runCommand(id)
          }
        },
        el('span', { class: 'mi-icon', html: item.icon }),
        el('span', {}, label || item.label),
        el('span', { class: 'k', dir: 'ltr' }, item.key)
      )
    }
    const recents = recentSymbols()
      .slice(0, QUICK)
      .map(ch => symbolButton(symbolOf(ch), pick))
    for (const b of recents) b.addEventListener('mousedown', keep)
    openPanel(
      button,
      el(
        'div',
        { class: 'sym-panel' },
        el('div', { class: 'sym-grid' }, ...recents),
        ...SYMBOL_ITEMS.map(id => command(id)),
        el('hr', {}),
        command('special_chars', 'סימנים תורניים…'),
        command('symbol', 'עוד סמלים…')
      ),
      'סמל'
    )
  }
  return button
}

export function blocksButton() {
  const button = ribbonButton(
    { 'data-tool': 'autotext', title: 'קטעים מעוצבים ששמרתם, להוספה בלחיצה', 'aria-haspopup': 'menu' },
    cmdIcon(commands.get('autotext')) || uiIcon('paste'),
    'קטעים מוכנים'
  )
  button.onclick = () => {
    const blocks = allBlocks()
    menu(
      button,
      [
        ...blocks.slice(0, MOST_BLOCKS).map(block => ({
          label: block.name,
          run: () => import('../../dialogs/autotext.js').then(m => m.useBlock(block))
        })),
        blocks.length ? '-' : null,
        ...['autotext', 'autotext_save', 'autotext_expand'].map(id => commandMenuItem(id))
      ],
      { commandRows: true }
    )
  }
  return button
}
