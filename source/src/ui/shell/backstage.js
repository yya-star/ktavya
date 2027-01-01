// "קובץ" במראה אופיס: חלון מלא במקום רצועה – רשימת הפעולות בצד, ושאר הקבוצות של לשונית "קובץ" כאריחים.
// הפקודות והסדר הם אלה של לשונית "קובץ" אחרי ההתאמה האישית של המשתמש (הסתרה וסידור נשמרים).
import { el } from '../../util.js'
import { commands, runCommand } from '../../commands.js'
import { cmdIcon, uiIcon } from '../icons.js'
import { labelOf } from './ribbon/custom.js'
import { docState } from '../../ctx/doc.js'
import { shapeTemplate } from '../../doc/model.js'
import { userPrefs } from '../../ctx/prefs.js'

import { services } from '../../ctx/services.js'
import { openRecent, recentFileList } from '../dialogs/recent.js'
import { itemCommands, visibleGroups } from './ribbon/groups.js'
import { familiarUi } from './visual-flags.js'
import { shapeCards } from './pageshapes.js'

/** האם לחיצה על "קובץ" פותחת מסך מלא
 * @param {any} prefs */
export const fileAsScreen = prefs =>
  prefs.fileScreen === 'on' || (prefs.fileScreen !== 'off' && (prefs.fileWindow || familiarUi()))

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
      const controls = [...panel.querySelectorAll('button,input,select,textarea,a[href],[tabindex]')].filter(
        b => !b.disabled && b.tabIndex >= 0 && b.getClientRects().length
      )
      const first = controls[0]
      const last = controls.at(-1)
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
  const groups = visibleGroups(tab.id, tab.groups, userPrefs.prefs)
  const buttonsOf = group => [...new Set(group.items.flatMap(itemCommands))].map(button).filter(Boolean)

  // בממשק המוכר, כמו ב־Word: הפעולות על החיבור ברשימה, וכל נושא אחר נפתח בדף משלו
  const homePage = () => [
    el('h2', {}, 'מסמך חדש'),
    el(
      'div',
      { class: 'ss-shapes' },
      ...shapeCards(id => {
        close()
        services.file.newDoc(shapeTemplate(id))
      })
    ),
    el(
      'div',
      { class: 'ss-mine' },
      el(
        'button',
        {
          type: 'button',
          class: 'btn sm',
          'data-new': 'leaflet',
          onclick: () => {
            close()
            services.ui.newDoc('leaflet')
          }
        },
        'עלון או מודעה…'
      )
    ),
    el('h3', {}, 'קבצים אחרונים'),
    el(
      'div',
      { class: 'bs-recent' },
      recentFileList({
        searchable: guided,
        onOpen: f => {
          close()
          openRecent(f.path, f.name)
        }
      })
    )
  ]
  const groupPage = group => () => [
    el('h2', {}, group.name),
    el(
      'div',
      { class: 'bs-grid bs-wide' },
      ...buttonsOf(group).map(b => {
        const desc = commands.get(b.dataset.cmd).desc
        if (desc) b.lastElementChild.append(el('small', {}, desc))
        return b
      })
    )
  ]
  function pages() {
    const show = (nav, build) => {
      for (const b of side.querySelectorAll('[aria-current]')) b.removeAttribute('aria-current')
      nav.setAttribute('aria-current', 'page')
      content.replaceChildren(...build())
      content.scrollTop = 0
    }
    const page = (name, icon, build, id) => {
      const nav = el(
        'button',
        { type: 'button', class: 'bs-page', 'data-page': id, onclick: () => show(nav, build) },
        el('span', { class: 'bs-ic', html: icon }),
        el('span', {}, name)
      )
      return nav
    }
    const home = page('חדש ואחרונים', uiIcon('file'), homePage, 'home')
    const [main, ...rest] = groups
    side.append(
      home,
      // "חדש" ו"אחרונים" הם הדף הראשון
      ...(main ? buttonsOf(main).filter(b => !['new', 'recent_files'].includes(b.dataset.cmd)) : []),
      el('hr'),
      ...rest
        .filter(group => buttonsOf(group).length)
        .map(group => page(group.name, buttonsOf(group)[0].firstElementChild.innerHTML, groupPage(group), group.id))
    )
    show(home, homePage)
  }
  if (familiarUi()) pages()
  else
    groups.forEach((group, index) => {
      const buttons = buttonsOf(group)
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
    ...(familiarUi() ? [button('settings')].filter(Boolean) : []),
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
  const first = side.querySelector('.bs-page, [data-cmd]') || (guided && side.querySelector('.bs-back'))
  if (first) first.focus()
}
