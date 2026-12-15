// פלטת פקודות (F2). כוכב ליד פקודה = בסרגל הגישה המהירה (מועדפים); בלי חיפוש – המועדפים ראשונים, אחריהם האחרונות
import { el, stripNikud } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'
import { commands, runCommand, shortcutMap, setStyle, officeKeyOf } from '../../commands.js'
import { keyName } from '../../editor/notes.js'
import Fuse from 'fuse'
import { qaList } from './quick-access.js'

export function openPalette() {
  if (document.querySelector('.palette')) return
  const keys = shortcutMap()
  const keyOf = id => {
    const e = Object.entries(keys).find(([, v]) => v === id)
    return e ? keyName(e[0]) : ''
  }
  const items = []
  for (const s of docState.meta.systems) {
    const ok = officeKeyOf(s)
    items.push({
      id: 'note:' + s.id,
      name: 'ביאור: ' + s.name + ' (פתיחה/סגירה)',
      group: 'הערות',
      key: keyName(s.key) + (ok ? ' / ' + keyName(ok) : '')
    })
  }
  for (const c of commands.values())
    items.push({ id: c.id, name: c.name, group: c.group, desc: c.desc || '', short: c.short || '', key: keyOf(c.id) })
  for (const [id, s] of Object.entries(docState.meta.styles.para))
    if (id !== 'note') items.push({ id: 'style:' + id, name: 'סגנון פסקה: ' + s.name, group: 'סגנונות' })
  const back = el('div', { class: 'dlg-back', style: { background: 'rgba(0,0,0,.12)' } })
  const inp = el('input', {
    type: 'text',
    placeholder: 'שם פעולה או קיצור מקשים…',
    'aria-label': 'חיפוש פקודה',
    role: 'combobox',
    'aria-controls': 'command-results',
    'aria-expanded': 'true',
    'aria-autocomplete': 'list'
  })
  const list = el('div', { class: 'pl-list', role: 'listbox', id: 'command-results', 'aria-label': 'פקודות' })
  const box = el('div', { class: 'palette' }, inp, list)
  back.append(box)
  document.body.append(back)
  const view = docState.activeView()
  let hl = 0,
    shown = []
  const recent = userPrefs.prefs.recentCmds || []
  const normalized = text =>
    stripNikud(text)
      .toLowerCase()
      .replace(/["׳״']/g, '')
  for (const it of items) {
    it.searchText = normalized([it.name, it.short, it.group, it.key, it.id, it.desc].join(' '))
    it.nName = normalized(it.name)
    it.nShort = normalized(it.short || '')
    it.nDesc = normalized(it.desc || '')
  }
  // חיפוש סלחני (Fuse.js) – אחרי ההתאמות המדויקות מוצגות גם פקודות עם שגיאת הקלדה או ניסוח קרוב
  const fuse = new Fuse(items, {
    keys: [
      { name: 'nName', weight: 3 },
      { name: 'nShort', weight: 2 },
      { name: 'nDesc', weight: 0.6 }
    ],
    threshold: 0.38,
    ignoreLocation: true,
    minMatchCharLength: 2
  })
  function render() {
    const q = normalized(inp.value.trim()).split(/\s+/).filter(Boolean)
    shown = items.filter(it => q.every(w => it.searchText.includes(w)))
    if (q.length) {
      const term = q.join(' ')
      const rank = it =>
        normalized(it.key || '') === term || normalized(it.name) === term
          ? 0
          : normalized(it.name).includes(term) || normalized(it.short || '').includes(term)
            ? 1
            : 2
      shown.sort((a, b) => rank(a) - rank(b))
      if (term.length >= 3) {
        const have = new Set(shown)
        for (const r of fuse.search(term, { limit: 30 }))
          if (!have.has(r.item)) {
            r.item.fuzzy = true
            shown.push(r.item)
          }
      }
    }
    if (!q.length) {
      const fav = qaList()
      const order = it => {
        const f = fav.indexOf(it.id)
        if (f >= 0) return f
        const r = recent.indexOf(it.id)
        return r >= 0 ? 100 + r : 999
      }
      shown.sort((a, b) => order(a) - order(b))
    }
    hl = Math.min(hl, Math.max(0, shown.length - 1))
    list.innerHTML = ''
    if (!shown.length) {
      list.append(el('div', { class: 'pl-empty', role: 'status' }, 'לא נמצאה פקודה מתאימה'))
      inp.removeAttribute('aria-activedescendant')
    } else inp.setAttribute('aria-activedescendant', 'command-' + hl)
    const start = Math.max(0, Math.min(hl - 40, shown.length - 80))
    shown.slice(start, start + 80).forEach((it, offset) => {
      const i = start + offset
      const row = el(
        'div',
        {
          id: 'command-' + i,
          role: 'option',
          'aria-selected': String(i === hl),
          class: 'pl-item' + (i === hl ? ' hl' : '')
        },
        el('span', { class: 'g' }, it.group),
        el('span', { class: 'n' }, it.name, i === hl && it.desc ? el('small', { class: 'd' }, it.desc) : null),
        el('span', { class: 'k' }, it.key || ''),
        starOf(it)
      )
      row.addEventListener('mousedown', e => {
        e.preventDefault()
        choose(it)
      })
      list.append(row)
    })
    const h = list.querySelector('.hl')
    if (h) h.scrollIntoView({ block: 'nearest' })
  }
  // כוכב: הוספה לסרגל הגישה המהירה או הסרה ממנו (רק פקודות; לא סגנונות)
  function starOf(it) {
    if (!commands.has(it.id)) return el('span', { class: 'star none' })
    const on = qaList().includes(it.id)
    const b = el(
      'button',
      {
        class: 'star' + (on ? ' on' : ''),
        tabindex: '-1',
        title: on ? 'הסרה מסרגל הגישה המהירה (Ctrl+D)' : 'הוספה לסרגל הגישה המהירה (Ctrl+D)',
        'aria-label': on ? 'הסרה מהמועדפים' : 'הוספה למועדפים',
        'aria-pressed': String(on)
      },
      on ? '★' : '☆'
    )
    b.addEventListener('mousedown', e => {
      e.preventDefault()
      e.stopPropagation()
      toggleFav(it)
    })
    return b
  }
  function toggleFav(it) {
    if (!commands.has(it.id)) return
    const list = qaList()
    userPrefs.prefs.qa = list.includes(it.id) ? list.filter(x => x !== it.id) : [...list, it.id]
    userPrefs.savePrefs()
    events.emit('qa')
    render()
  }
  function close() {
    back.remove()
    try {
      view.focus()
    } catch (e) {}
  }
  function choose(it) {
    close()
    userPrefs.prefs.recentCmds = [it.id, ...recent.filter(x => x !== it.id)].slice(0, 12)
    userPrefs.savePrefs()
    setTimeout(() => {
      if (it.id.startsWith('style:')) setStyle(it.id.slice(6))
      else runCommand(it.id)
    }, 10)
  }
  inp.addEventListener('input', () => {
    hl = 0
    render()
  })
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') {
      hl = Math.min(hl + 1, shown.length - 1)
      render()
      e.preventDefault()
    } else if (e.key === 'ArrowUp') {
      hl = Math.max(hl - 1, 0)
      render()
      e.preventDefault()
    } else if (e.key === 'Tab') {
      e.preventDefault()
      close()
    } else if (e.key === 'End' && e.ctrlKey) {
      hl = Math.max(0, shown.length - 1)
      render()
      e.preventDefault()
    } else if (e.key === 'Home' && e.ctrlKey) {
      hl = 0
      render()
      e.preventDefault()
    } else if (e.key === 'Enter') {
      if (shown[hl]) choose(shown[hl])
      e.preventDefault()
    } else if ((e.key === 'd' || e.key === 'D' || e.key === 'ג') && e.ctrlKey) {
      if (shown[hl]) toggleFav(shown[hl])
      e.preventDefault()
    } else if (e.key === 'Escape' || e.key === 'F2') {
      close()
      e.preventDefault()
    }
  })
  back.addEventListener('mousedown', e => {
    if (e.target === back) close()
  })
  render()
  inp.focus()
}
