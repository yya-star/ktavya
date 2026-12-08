import { app } from '../../ctx.js'
import { el } from '../../util.js'
import { runCommand } from '../../commands.js'
import { keyName } from '../../editor/notes.js'
import { WORD_SYSTEMS } from '../../word/wordmode.js'

export function quickNotesBar() {
  const bar = el('div', { class: 'note-strip', role: 'toolbar', 'aria-label': 'גישה מהירה לביאורים' })
  const buttons = el('div', { class: 'series-buttons' })
  const action = (name, id, hint) => el('button', {
    type: 'button', class: 'note-tool', 'data-action': id, title: hint || name,
    onmousedown: e => e.preventDefault(), onclick: () => runCommand(id),
  }, name)
  const back = action('↩ חזרה לציון', 'back_to_anchor')
  const child = action('＋ ביאור פנימי', 'note_nested', 'הוספת ביאור בתוך הביאור הנוכחי · Shift+F4')
  // 3.2: מקום הסרגל (למעלה / למטה / בצד) וקיפול בחץ
  const toggle = el('button', { type: 'button', class: 'note-strip-toggle', onmousedown: e => e.preventDefault(), onclick: () => { app.prefs.noteStripClosed = !app.prefs.noteStripClosed; app.savePrefs(); place() } })
  bar.append(toggle, buttons, child, back, action('סגנונות', 'styles_pane'), action('הגדרת עמוד', 'standard_page'), action('בדיקת דף','check_page_objects'), action('הדפסה', 'print'))
  function context() {
    bar.querySelector('[data-action="check_page_objects"]').hidden=!app.pageWrite?.active
    const print = bar.querySelector('[data-action="print"]')
    print.textContent = app.pageWrite?.active ? 'הדפסת דפי הכתיבה' : 'הדפסת עימוד הספר'
    const inner = app.activeInner
    const enabled = !!inner?.innerView && !inner.innerView.isDestroyed && app.activeView() === inner.innerView
    child.hidden = !enabled || !!app.meta?.word
    back.hidden = !enabled
    for (const b of buttons.children) {
      const active = enabled && inner.node.attrs.sys === b.dataset.sys
      b.setAttribute('aria-pressed', String(active))
      b.title = enabled ? 'בעריכת ' + app.sys(inner.node.attrs.sys).name + ' · ' +
        (active || app.meta.settings.returnOnOtherSeries !== false ? 'לחיצה לחזרה לציון' : 'לחיצה להצגת המערכת הפעילה') : b.dataset.hint
    }
  }
  function place() {
    const where = ['top', 'bottom', 'side'].includes(app.prefs.noteStrip) ? app.prefs.noteStrip : 'top'
    const closed = !!app.prefs.noteStripClosed
    bar.dataset.place = where
    bar.classList.toggle('collapsed', closed)
    const arrows = { top: closed ? '▾' : '▴', bottom: closed ? '▴' : '▾', side: closed ? '◂' : '▸' }
    toggle.textContent = arrows[where]
    toggle.title = closed ? 'פתיחת סרגל הביאורים' : 'קיפול סרגל הביאורים'
    toggle.setAttribute('aria-expanded', String(!closed))
    const ws = app.instance?.ws, status = app.instance?.status
    if (!ws) return
    if (where === 'side') { if (bar.parentNode !== ws.el || ws.el.firstChild !== bar) ws.el.prepend(bar) }
    else if (where === 'bottom') { if (bar.nextSibling !== status?.el) document.body.insertBefore(bar, status?.el || null) }
    else if (bar.nextSibling !== ws.el) document.body.insertBefore(bar, ws.el)
  }
  app.on('notestrip', () => { place(); render() })
  function render() {
    place()
    bar.hidden = !app.meta || !!app.meta.leaflet || app.prefs.noteStrip === 'off'
    if (bar.hidden) return
    bar.querySelector('[data-action="standard_page"]').hidden = !!app.meta.word
    const systems = app.meta.systems.filter(s => !s.nestedOnly && (!app.meta.word || WORD_SYSTEMS.has(s.id)))
    buttons.replaceChildren(...systems.map(s => {
      const b = action(s.name, 'note:' + s.id, s.name + (s.key ? ' · ' + keyName(s.key) : ''))
      b.dataset.sys = s.id; b.dataset.hint = b.title; b.style.setProperty('--nc', s.color)
      return b
    }))
    context()
  }
  app.on('view-changed',context)
  for (const event of ['tab', 'meta']) app.on(event, render)
  for (const event of ['selection', 'noteOpen', 'noteClose', 'pagewrite']) app.on(event, context)
  return bar
}
