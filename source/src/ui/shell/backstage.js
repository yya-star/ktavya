// "קובץ" במראה אופיס: חלון מלא במקום רצועה – רשימת הפעולות בצד, ושאר הקבוצות של לשונית "קובץ" כאריחים.
// הפקודות והסדר הם אלה של לשונית "קובץ" אחרי ההתאמה האישית של המשתמש (הסתרה וסידור נשמרים).
import { el } from '../../util.js'
import { commands, runCommand } from '../../commands.js'
import { cmdIcon, uiIcon } from '../icons.js'
import { labelOf } from './ribbon/custom.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'

import { itemCommands, visibleGroups } from './ribbon/groups.js'

let activeClose = null
export function openBackstage(tab, showRibbon) {
  activeClose?.()
  const guided = userPrefs.prefs.uxFiles !== false
  const hidden = userPrefs.prefs.ribbon.hidden
  const back = document.activeElement
  const close = () => {
    activeClose = null
    panel.remove()
    document.removeEventListener('keydown', onKey, true)
    if (back instanceof HTMLElement) back.focus({ preventScroll: true })
  }
  const onKey = e => {
    if (!panel.isConnected || document.querySelector('.dlg-back')) return
    if (guided && e.key === 'Tab') {
      const buttons = [...panel.querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length)
      const first = buttons[0]
      const last = buttons.at(-1)
      if (
        first &&
        (!panel.contains(document.activeElement) || document.activeElement === (e.shiftKey ? first : last))
      ) {
        e.preventDefault()
        const next = e.shiftKey ? last : first
        next.focus()
      }
    }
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
    else {
      content.append(el('h3', {}, group.name))
      // מפרידים הדפסה מייצוא רק אם הסדר מאפשר זאת, בלי להזיז פקודות שהמשתמש סידר.
      const split = buttons.findIndex(b => b.dataset.cmd.startsWith('export_'))
      if (
        guided &&
        group.id === 'f_out' &&
        split > 0 &&
        buttons.slice(0, split).every(b => /^print(_|$)/.test(b.dataset.cmd)) &&
        buttons.slice(split).every(b => b.dataset.cmd.startsWith('export_'))
      ) {
        for (const [name, list] of [
          ['הדפסה ושמירה כ־PDF', buttons.slice(0, split)],
          ['ייצוא עותק לקובץ', buttons.slice(split)]
        ])
          content.append(
            el('div', { class: 'hint', style: { margin: '8px 0 4px' } }, name),
            el('div', { class: 'bs-grid', role: 'group', 'aria-label': name }, ...list)
          )
      } else content.append(el('div', { class: 'bs-grid' }, ...buttons))
    }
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
  activeClose = close
  document.body.append(panel)
  document.addEventListener('keydown', onKey, true)
  const first = side.querySelector('[data-cmd]') || (guided && side.querySelector('.bs-back'))
  if (first) first.focus()
}
