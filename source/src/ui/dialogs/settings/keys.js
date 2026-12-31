// הגדרות › קיצורי מקלדת
// (הוצא מתוך חלון ההגדרות; ctx = { meta, changed, setTab } מהחלון)
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { events } from '../../../ctx/events.js'
import { commands } from '../../../commands.js'
import { keyName } from '../../../editor/notes.js'
import { scope, recordKey } from '../controls.js'

export function tKeys(c, redraw, ctx) {
  c.append(
    el(
      'div',
      { class: 'hint' },
      'לחץ על תא הקיצור והקש צירוף חדש. Delete מבטל את הקיצור. אם הדפדפן תופס צירוף מסוים, הפקודה זמינה תמיד גם בפלטת הפקודות (F2) ובסרגל. קיצורי מערכות ההערות נקבעים בלשונית ״מערכות הערות״.'
    )
  )
  const t = el('table', { class: 'tbl' })
  t.append(el('tr', {}, el('th', {}, 'קבוצה'), el('th', {}, 'פקודה'), el('th', {}, 'קיצור'), el('th', {}, '')))
  const over = userPrefs.prefs.keys
  for (const cmd of commands.values()) {
    const cur = cmd.id in over ? over[cmd.id] : cmd.key
    const inp = el('input', { type: 'text', class: 'keyin', readonly: true, value: keyName(cur || '') })
    recordKey(inp, k => {
      over[cmd.id] = k
      userPrefs.savePrefs()
      inp.value = keyName(k)
      events.emit('ribbon')
    })
    t.append(
      el(
        'tr',
        {},
        el('td', { style: { color: 'var(--muted)' } }, cmd.group),
        el('td', {}, cmd.name),
        el('td', { style: { width: '150px' } }, inp),
        el(
          'td',
          {},
          cmd.id in over
            ? el(
                'button',
                {
                  class: 'btn sm',
                  onclick: () => {
                    delete over[cmd.id]
                    userPrefs.savePrefs()
                    redraw()
                  }
                },
                'ברירת מחדל'
              )
            : null
        )
      )
    )
  }
  c.append(scope('me'), t)
}
