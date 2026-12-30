// הגדרות › קיצורי מקלדת
// (הוצא מתוך חלון ההגדרות; ctx = { meta, changed, setTab } מהחלון)
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { events } from '../../../ctx/events.js'
import { docState } from '../../../ctx/doc.js'
import { commands, keyedStyleName, shortcutMap } from '../../../commands.js'
import { keyName } from '../../../editor/notes.js'
import { scope, recordKey } from '../controls.js'

// בודקים גם קיצורים חלופיים לפי המפה שמשמשת את העורך בפועל.
export function keyWarning(key, id, map = null) {
  if (!key || userPrefs.prefs?.uxNotes === false) return ''
  const owner = (map || shortcutMap())[key]
  if (!owner || owner === id) return ''
  const name =
    commands.get(owner)?.name ||
    docState.meta?.systems.find(s => 'note:' + s.id === owner)?.name ||
    keyedStyleName(owner) ||
    owner
  return 'הקיצור ' + keyName(key) + ' כבר משויך ל״' + name + '״. יש לבחור צירוף אחר.'
}

export function tKeys(c, redraw, ctx) {
  const protect = userPrefs.prefs.uxNotes !== false
  c.append(
    el(
      'div',
      { class: 'hint' },
      protect
        ? 'לחיצה או Enter מתחילים הקלטה. Esc מבטל, Delete מסיר קיצור. קיצורי הביאורים נמצאים בהגדרות מערכת הביאורים.'
        : 'לחץ על תא הקיצור והקש צירוף חדש. Delete מבטל את הקיצור. אם הדפדפן תופס צירוף מסוים, הפקודה זמינה תמיד גם בפלטת הפקודות (F2) ובסרגל. קיצורי מערכות ההערות נקבעים בלשונית ״מערכות הערות״.'
    )
  )
  const t = el('table', { class: 'tbl' })
  t.append(el('tr', {}, el('th', {}, 'קבוצה'), el('th', {}, 'פקודה'), el('th', {}, 'קיצור'), el('th', {}, '')))
  const over = userPrefs.prefs.keys
  const map = protect ? shortcutMap() : null
  const rows = []
  for (const cmd of commands.values()) {
    const cur = cmd.id in over ? over[cmd.id] : cmd.key
    const inp = el('input', {
      type: 'text',
      class: 'keyin',
      readonly: true,
      value: keyName(cur || ''),
      'data-shortcut': cmd.id,
      'aria-label': protect ? 'קיצור עבור ' + cmd.name : null
    })
    const warning = protect ? el('div', { role: 'status' }, keyWarning(cur, cmd.id, map)) : null
    const conflict = key => {
      if (!warning) return false
      warning.textContent = keyWarning(key, cmd.id)
      return !!warning.textContent
    }
    const reset = el(
      'button',
      {
        class: 'btn sm',
        hidden: !(cmd.id in over),
        'aria-label': protect ? 'שחזור הקיצור של ' + cmd.name : null,
        onclick: () => {
          if (conflict(cmd.key)) return
          delete over[cmd.id]
          userPrefs.savePrefs()
          if (!protect) return redraw()
          inp.value = keyName(cmd.key)
          inp.focus()
          reset.hidden = true
          events.emit('ribbon')
          events.emit('notestrip')
        }
      },
      'ברירת מחדל'
    )
    recordKey(inp, k => {
      if (conflict(k)) return
      over[cmd.id] = k
      userPrefs.savePrefs()
      inp.value = keyName(k)
      events.emit('ribbon')
      if (protect) {
        reset.hidden = false
        events.emit('notestrip')
      }
    })
    const tr = el(
      'tr',
      {},
      el('td', { style: { color: 'var(--muted)' } }, cmd.group),
      el('td', {}, cmd.name, warning),
      el('td', { style: { width: '150px' } }, inp),
      el('td', {}, protect || cmd.id in over ? reset : null)
    )
    t.append(tr)
    if (protect) rows.push({ tr, inp, name: (cmd.group + ' ' + cmd.name).toLowerCase() })
  }
  if (protect) {
    const label = 'חיפוש לפי פקודה, קבוצה או קיצור'
    const search = el('input', { type: 'search', placeholder: label, 'aria-label': label })
    const count = el('span', { class: 'hint', role: 'status' })
    search.addEventListener('input', () => {
      const term = search.value.trim().toLowerCase()
      let n = 0
      for (const { tr, inp, name } of rows) {
        tr.hidden = !name.includes(term) && !inp.value.toLowerCase().includes(term)
        if (!tr.hidden) n++
      }
      count.textContent = term ? (n ? n + ' מתוך ' + rows.length + ' פקודות' : 'לא נמצאו פקודות') : ''
    })
    c.append(search, count)
  }
  c.append(scope('me'), t)
}
