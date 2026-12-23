import { showSystemNotes } from '../shell/notelist.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { el } from '../../util.js'
import { runCommand, officeKeyOf, shortcutMap } from '../../commands.js'
import { keyName, canNest } from '../../editor/notes.js'
import { menu } from '../dom.js'
import { selectNoteSystem } from '../dialogs/settings/systems.js'
import { WORD_SYSTEMS } from '../../word/wordmode.js'

export function systemMenuItems(s) {
  return [
    { label: 'רשימת ביאורים במערכת זו', run: () => showSystemNotes(s.id) },
    ...(docState.meta?.word
      ? []
      : [
          '-',
          {
            label: 'הגדרות המערכת…',
            run: () => {
              selectNoteSystem(s.id)
              services.ui.settings('systems')
            }
          },
          {
            label: 'סגנון הביאור…',
            run: () => import('../styles/stylemanager.js').then(m => m.openStyleManager('notes:' + s.id))
          }
        ])
  ]
}

// בורר צר קורא את הכפתורים שנבנו לחיבור הנוכחי, כולל הסינון של מצב Word.
// אם הוחלף החיבור או שהכפתור הוסר בזמן שהתפריט פתוח, הבחירה הישנה מתבטלת.
export function compactNoteItems(bar) {
  if (userPrefs.prefs.visualWorkspace === false || bar.hidden || bar.classList.contains('collapsed')) return []
  const tab = docState.tab
  const current = docState.activeInner
  return [...bar.querySelectorAll('.note-tool[data-action]')]
    .filter(button => !button.hidden && !button.disabled)
    .map(button => ({
      label: button.textContent,
      title: button.title,
      commandId: button.dataset.action,
      run: () => {
        if (
          userPrefs.prefs.visualWorkspace !== false &&
          docState.tab === tab &&
          docState.activeInner === current &&
          button.isConnected &&
          !button.hidden &&
          !bar.hidden &&
          !bar.classList.contains('collapsed')
        )
          button.click()
      }
    }))
}

export function quickNotesBar() {
  const bar = el('div', { class: 'note-strip', role: 'toolbar', 'aria-label': 'גישה מהירה לביאורים' })
  const buttons = el('div', { class: 'series-buttons' })
  const action = (name, id, hint) =>
    el(
      'button',
      {
        type: 'button',
        class: 'note-tool',
        'data-action': id,
        title: hint || name,
        onmousedown: e => e.preventDefault(),
        onclick: () => runCommand(id)
      },
      name
    )
  const back = action('↩ חזרה לציון', 'back_to_anchor')
  const child = action('＋ ביאור פנימי', 'note_nested', 'הוספת ביאור בתוך הביאור הנוכחי · Shift+F4')
  // מקום הסרגל (למעלה / למטה / בצד) וקיפול בחץ
  const toggle = el('button', {
    type: 'button',
    class: 'note-strip-toggle',
    onmousedown: e => e.preventDefault(),
    onclick: () => {
      userPrefs.prefs.noteStripClosed = !userPrefs.prefs.noteStripClosed
      userPrefs.savePrefs()
      place()
    }
  })
  // רק ביאורים בסרגל הזה. סגנונות / הגדרת עמוד / בדיקת דף / הדפסה נמצאים ברצועה (היו כפולים)
  const chooser = el(
    'button',
    {
      type: 'button',
      class: 'visual-note-menu',
      style: { display: 'none' },
      'aria-haspopup': 'menu',
      'aria-label': 'בחירת מערכת ביאורים ופעולות ביאור',
      onmousedown: e => e.preventDefault(),
      onclick: () => {
        const items = compactNoteItems(bar)
        if (items.length) menu(chooser, items)
      }
    },
    'ביאורים ▾'
  )
  bar.append(toggle, buttons, child, back, chooser)
  function context() {
    const inner = docState.activeInner
    const enabled = !!inner?.innerView && !inner.innerView.isDestroyed && docState.activeView() === inner.innerView
    child.hidden = !enabled || !!docState.meta?.word
    back.hidden = !enabled
    chooser.hidden = !buttons.children.length && !enabled
    for (const b of buttons.children) {
      const active = enabled && inner.node.attrs.sys === b.dataset.sys
      b.setAttribute('aria-pressed', String(active))
      b.title = enabled
        ? 'בעריכת ' +
          docState.sys(inner.node.attrs.sys).name +
          ' · ' +
          (!active && canNest(inner.node.attrs.sys, b.dataset.sys)
            ? 'לחיצה להוספת ' + docState.sys(b.dataset.sys).name + ' בתוך הביאור'
            : active || docState.meta.settings.returnOnOtherSeries !== false
              ? 'לחיצה לחזרה לציון'
              : 'לחיצה להצגת המערכת הפעילה')
        : b.dataset.hint + ' · לחיצה ימנית לרשימה ולפעולות'
    }
  }
  function place() {
    const where = ['top', 'bottom', 'side'].includes(userPrefs.prefs.noteStrip) ? userPrefs.prefs.noteStrip : 'top'
    const closed = !!userPrefs.prefs.noteStripClosed
    bar.dataset.place = where
    bar.classList.toggle('collapsed', closed)
    const arrows = { top: closed ? '▾' : '▴', bottom: closed ? '▴' : '▾', side: closed ? '◂' : '▸' }
    toggle.textContent = arrows[where]
    toggle.title = closed ? 'פתיחת סרגל הביאורים' : 'קיפול סרגל הביאורים'
    toggle.setAttribute('aria-expanded', String(!closed))
    const ws = services.instance?.ws,
      status = services.instance?.status
    if (!ws) return
    // 'top' = בתוך שורת הלשוניות של הרצועה (אין שורה נוספת); 'bottom' / 'side' כמו קודם
    docState.noteStripTop = where === 'top' ? bar : null
    bar.classList.toggle('in-tabs', where === 'top')
    if (where === 'top') {
      const rt = services.instance?.rtabs
      if (rt && bar.parentNode !== rt) {
        const ic = rt.querySelector('.rtab-ic')
        rt.insertBefore(bar, ic || null)
      }
      return
    }
    if (where === 'side') {
      if (bar.parentNode !== ws.el || ws.el.firstChild !== bar) ws.el.prepend(bar)
    } else if (where === 'bottom') {
      if (bar.nextSibling !== status?.el) document.body.insertBefore(bar, status?.el || null)
    }
  }
  events.on('notestrip', () => {
    place()
    render()
  })
  function render() {
    place()
    bar.hidden = !docState.meta || !!docState.meta.leaflet || userPrefs.prefs.noteStrip === 'off'
    if (bar.hidden) return
    const systems = docState.meta.systems.filter(s => !s.nestedOnly && (!docState.meta.word || WORD_SYSTEMS.has(s.id)))
    const map = userPrefs.prefs.uxNotes === false ? null : shortcutMap()
    if (map) {
      const key = Object.keys(map).find(k => map[k] === 'note_nested')
      child.title = 'הוספת ביאור בתוך הביאור הנוכחי' + (key ? ' · ' + keyName(key) : '')
    }
    buttons.replaceChildren(
      ...systems.map((s, index) => {
        const ok = officeKeyOf(s, map)
        const key = !map || map[s.key] === 'note:' + s.id ? s.key : ''
        const b = action(
          s.name,
          'note:' + s.id,
          s.name + (key ? ' · ' + keyName(key) : '') + (ok ? ' · ' + keyName(ok) + ' (כמו ב־Word)' : '')
        )
        b.dataset.sys = s.id
        b.dataset.seriesIndex = String(index + 1)
        b.dataset.hint = b.title
        b.style.setProperty('--nc', s.color)
        const showMenu = e => {
          e.preventDefault()
          e.stopPropagation()
          menu(b, [{ label: 'פתיחה / חזרה לציון', run: () => runCommand('note:' + s.id) }, ...systemMenuItems(s)])
        }
        b.addEventListener('contextmenu', showMenu)
        b.addEventListener('keydown', e => {
          if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) showMenu(e)
        })
        return b
      })
    )
    context()
  }
  events.on('view-changed', context)
  for (const event of ['tab', 'meta']) events.on(event, render)
  for (const event of ['selection', 'noteOpen', 'noteClose', 'pagewrite']) events.on(event, context)
  return bar
}
