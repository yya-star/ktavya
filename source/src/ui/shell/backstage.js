// "קובץ" במראה אופיס: חלון מלא במקום רצועה – רשימת הפעולות בצד, ושאר הקבוצות של לשונית "קובץ" כאריחים.
// הפקודות והסדר הם אלה של לשונית "קובץ" אחרי ההתאמה האישית של המשתמש (הסתרה וסידור נשמרים).
import { el } from '../../util.js'
import { commands, runCommand } from '../../commands.js'
import { cmdIcon, uiIcon } from '../icons.js'
import { labelOf } from './ribbon/custom.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'

import { itemCommands, visibleGroups } from './ribbon/groups.js'

export function openBackstage(tab, showRibbon) {
  document.querySelector('.backstage')?.remove()
  const hidden = userPrefs.prefs.ribbon.hidden
  const back = document.activeElement
  const close = () => {
    panel.remove()
    document.removeEventListener('keydown', onKey, true)
    if (back instanceof HTMLElement) back.focus({ preventScroll: true })
  }
  const onKey = e => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    close()
  }
  const button = id => {
    const c = commands.get(id)
    if (!c || hidden.includes(id)) return null
    const name = labelOf(id).name || c.name
    return el(
      'button',
      {
        type: 'button',
        'data-cmd': id,
        title: c.desc || name,
        onclick: () => {
          close()
          runCommand(id)
        }
      },
      el('span', { class: 'bs-ic', html: cmdIcon(c) || uiIcon('file') }),
      el('span', {}, name)
    )
  }
  const side = el('nav', { class: 'bs-side', 'aria-label': 'פעולות בקובץ' })
  side.append(
    el(
      'button',
      { type: 'button', class: 'bs-back', onclick: close },
      el('span', { class: 'bs-ic', html: uiIcon('back') }),
      el('span', {}, 'חזרה')
    )
  )
  const content = el('div', { class: 'bs-content' }, el('h2', {}, docState.meta?.title || 'חיבור חדש'))
  visibleGroups(tab.id, tab.groups, userPrefs.prefs).forEach((group, index) => {
    const buttons = [...new Set(group.items.flatMap(itemCommands))].map(button).filter(Boolean)
    if (!buttons.length) return
    // הקבוצה הראשונה ("חיבור": חדש, פתיחה, שמירה...) – ברשימה שבצד, כמו באופיס
    if (index === 0) side.append(...buttons)
    else content.append(el('h3', {}, group.name), el('div', { class: 'bs-grid' }, ...buttons))
  })
  side.append(
    el('span', { class: 'bs-gap' }),
    el(
      'button',
      {
        type: 'button',
        class: 'bs-ribbon',
        onclick: () => {
          close()
          showRibbon()
        }
      },
      el('span', {}, 'כל הפקודות כרצועה')
    )
  )
  const panel = el(
    'div',
    { class: 'backstage', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'קובץ' },
    side,
    content
  )
  document.body.append(panel)
  document.addEventListener('keydown', onKey, true)
  side.querySelector('[data-cmd]')?.focus()
}
