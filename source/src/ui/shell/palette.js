import { commandPaths } from './ribbon/paths.js'
// פלטת פקודות (F2). כוכב ליד פקודה = בסרגל הגישה המהירה (מועדפים); בלי חיפוש – המועדפים ראשונים, אחריהם האחרונות
import { el, stripNikud } from '../../util.js'
import { shownText } from '../i18n/translate.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'
import { commands, runCommand, shortcutMap, setStyle, officeKeyOf } from '../../commands.js'
import { keyName } from '../../editor/notes.js'
import Fuse from 'fuse'
import { qaList } from './quick-access.js'
import { visibleTabs, labelOf } from './ribbon/custom.js'
import { atlasView } from './ribbon/toolMap.js'
import { searchAliases, taskLabel, taskPhrases, systemPhrases, destructive } from './ribbon/catalog.js'

export function openPalette() {
  if (document.querySelector('.palette')) return
  const navigation = userPrefs.prefs.uxNavigation !== false
  const visual = userPrefs.prefs.visualCommands !== false
  const notes = userPrefs.prefs.uxNotes !== false
  const keys = shortcutMap()
  const shortcuts = new Map()
  for (const [key, id] of Object.entries(keys)) {
    if (!shortcuts.has(id)) shortcuts.set(id, [])
    shortcuts.get(id).push(keyName(key))
  }
  const keyOf = id => {
    const active = shortcuts.get(id) || []
    return navigation ? active.join(' / ') : active[0] || ''
  }
  /** @type {Array<{id:string, name:string, group:string, short?:string, key?:string, desc?:string, location?:string, original?:string, phrases?:string[]}>} */
  const entries = []
  const locations = commandPaths(visibleTabs(), userPrefs.prefs, docState.meta.systems)
  const locationOf = id => (locations.get(id) || []).map(p => p.label).join(' · ')
  for (const s of docState.meta.systems) {
    if (notes && s.nestedOnly) continue
    const id = 'note:' + s.id
    const ok = officeKeyOf(s, keys)
    entries.push({
      id,
      location: locationOf(id),
      phrases: navigation ? systemPhrases(s.role) : [],
      name: 'ביאור: ' + s.name + ' (פתיחה/סגירה)',
      group: 'הערות',
      key:
        notes || navigation ? (shortcuts.get(id) || []).join(' / ') : keyName(s.key) + (ok ? ' / ' + keyName(ok) : '')
    })
  }
  for (const c of commands.values())
    entries.push({
      id: c.id,
      name: (navigation && (labelOf(c.id).name || taskLabel(c.id))) || c.name,
      original: c.name,
      phrases: [...(navigation ? taskPhrases(c.id) : []), shownText(c.name)],
      group: c.group,
      desc: c.desc || '',
      short: c.short || '',
      key: keyOf(c.id),
      location: locationOf(c.id)
    })
  for (const [id, s] of Object.entries(docState.meta.styles.para))
    if (id !== 'note')
      entries.push({ id: 'style:' + id, name: 'סגנון פסקה: ' + s.name, group: 'סגנונות', key: keyOf('style:' + id) })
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
  const lab = navigation || !!userPrefs.prefs.lookLab
  // שמירת השורה המסומנת בגובה אחיד גם כשיש כמה נתיבים לאותה פקודה.
  const details = visual && navigation ? el('div', { class: 'pl-details' }) : null
  const status = el('div', { class: 'ux-context', role: 'status' })
  let mode = 'all',
    group = ''
  const count = el('span', { class: 'pl-count', role: 'status' })
  const groupPick = el(
    'select',
    { 'aria-label': 'קטגוריית פקודות' },
    el('option', { value: '' }, 'כל הקטגוריות'),
    ...[...new Set(entries.map(it => it.group))]
      .sort((a, b) => a.localeCompare(b, 'he'))
      .map(g => el('option', { value: g }, g))
  )
  const modes = [
    ['all', 'הכל'],
    ['fav', 'מועדפים'],
    ['recent', 'אחרונות']
  ]
  if (userPrefs.prefs.visualTop !== false) modes.push(['map', 'מפת הכלים'])
  const modeButtons = modes.map(([id, name]) =>
    el(
      'button',
      {
        type: 'button',
        'aria-pressed': String(id === mode),
        class: 'pl-mode',
        onclick: () => {
          mode = id
          box.classList.toggle('pl-map', mode === 'map')
          hl = 0
          modeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(modes[i][0] === mode)))
          render()
          inp.focus()
        }
      },
      name
    )
  )
  groupPick.onchange = () => {
    group = groupPick.value
    hl = 0
    render()
    inp.focus()
  }
  const map = modes.some(([id]) => id === 'map')
    ? atlasView({
        tabs: visibleTabs(),
        current: userPrefs.prefs.ribbonTab,
        prefs: userPrefs.prefs,
        query: inp,
        run: id => choose({ id }),
        show: (tab, group) => navigate({ tab, group }),
        allCommands: false,
        empty: 'אין התאמה. אפשר לנסות מילה קצרה יותר או לעבור ל"הכל".'
      })
    : null
  const box = el(
    'div',
    {
      class:
        'palette' + (lab ? ' pl-wide' : '') + (navigation ? ' ux-palette' : '') + (visual ? ' visual-palette' : ''),
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'מרכז הפקודות'
    },
    inp,
    lab
      ? el(
          'div',
          { class: 'pl-toolbar' },
          el('div', { class: 'pl-modes', role: 'group', 'aria-label': 'סינון פקודות' }, modeButtons),
          groupPick,
          count
        )
      : null,
    map?.nav,
    map?.grid,
    list,
    details,
    navigation ? status : null,
    lab
      ? el(
          'div',
          { class: 'pl-help' },
          el('span', {}, 'Enter הפעלה · Alt+Enter הצגה בסרגל'),
          el('span', {}, 'Ctrl+D מועדפים · Esc סגירה')
        )
      : null
  )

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
  const items = entries.map(it => ({
    ...it,
    searchText: normalized(
      [
        it.name,
        it.short,
        it.group,
        it.key,
        it.id,
        it.desc,
        it.location,
        searchAliases(it.id),
        it.original,
        ...(it.phrases || [])
      ].join(' ')
    ),
    exact: [it.original, ...(it.phrases || []), ...(shortcuts.get(it.id) || [])].filter(Boolean).map(normalized),
    nName: normalized(it.name),
    nShort: normalized(it.short || ''),
    nDesc: normalized(it.desc || ''),
    nLocation: normalized(it.location || '')
  }))
  // חיפוש סלחני (Fuse.js) – אחרי ההתאמות המדויקות מוצגות גם פקודות עם שגיאת הקלדה או ניסוח קרוב
  const fuse = new Fuse(items, {
    keys: [
      { name: 'nName', weight: 3 },
      { name: 'nShort', weight: 2 },
      { name: 'nDesc', weight: 0.6 },
      { name: 'nLocation', weight: 0.8 }
    ],
    threshold: 0.38,
    ignoreLocation: true,
    minMatchCharLength: 2
  })
  const batch = 80
  let start = 0,
    end = 0
  // גלילה בלבד אינה משנה את הבחירה. טעינה מהקצה העליון שומרת על מיקום הפקודה הנראית.
  if (visual)
    list.addEventListener('scroll', () => {
      if (!list.clientHeight || !shown.length) return
      if (start > 0 && list.scrollTop <= 48) {
        const first = list.firstElementChild
        const top = first.getBoundingClientRect().top
        const before = start
        start = Math.max(0, start - batch)
        list.prepend(...shown.slice(start, before).map((it, i) => resultRow(it, start + i)))
        list.scrollTop += first.getBoundingClientRect().top - top
      } else if (end < shown.length && list.scrollHeight - list.scrollTop - list.clientHeight <= 48) {
        const after = Math.min(end + batch, shown.length)
        list.append(...shown.slice(end, after).map((it, i) => resultRow(it, end + i)))
        end = after
      }
    })

  function render() {
    status.textContent = ''
    if (mode === 'map') {
      inp.removeAttribute('aria-activedescendant')
      return map.draw()
    }
    const q = normalized(inp.value.trim()).split(/\s+/).filter(Boolean)
    const fav = qaList()
    const allowed = it =>
      !lab ||
      ((!group || it.group === group) &&
        (mode === 'all' || (mode === 'fav' ? fav.includes(it.id) : recent.includes(it.id))))
    shown = items.filter(it => allowed(it) && q.every(w => it.searchText.includes(w)))
    if (q.length) {
      const term = q.join(' ')
      const rank = it =>
        normalized(it.key || '') === term || it.nName === term || (navigation && it.exact.includes(term))
          ? 0
          : it.nName.includes(term) || it.nShort.includes(term)
            ? 1
            : 2
      if (navigation) {
        // Ambiguous category/description hits must not preselect a delete action.
        const uncertain = it => destructive(it.id) && rank(it) > 0
        shown.sort((a, b) => Number(uncertain(a)) - Number(uncertain(b)) || rank(a) - rank(b))
      } else shown.sort((a, b) => rank(a) - rank(b))
      if (term.length >= 3) {
        const have = new Set(shown)
        for (const r of fuse.search(term, { limit: 30 }))
          if (!have.has(r.item) && allowed(r.item) && !(navigation && destructive(r.item.id))) {
            shown.push(r.item)
          }
      }
    }
    if (!q.length) {
      const order = it => {
        const f = fav.indexOf(it.id)
        if (f >= 0) return f
        const r = recent.indexOf(it.id)
        return r >= 0 ? 100 + r : 999
      }
      shown.sort((a, b) => (mode === 'recent' ? recent.indexOf(a.id) - recent.indexOf(b.id) : order(a) - order(b)))
    }
    if (lab) count.textContent = shown.length + ' פקודות'
    hl = Math.min(Math.max(hl, 0), Math.max(0, shown.length - 1))
    list.innerHTML = ''
    if (!shown.length) {
      list.append(el('div', { class: 'pl-empty', role: 'status' }, 'לא נמצאה פקודה מתאימה'))
      inp.removeAttribute('aria-activedescendant')
    } else inp.setAttribute('aria-activedescendant', 'command-' + hl)
    start = Math.max(0, Math.min(hl - batch / 2, shown.length - batch))
    end = Math.min(start + batch, shown.length)
    list.append(...shown.slice(start, end).map((it, i) => resultRow(it, start + i)))
    if (details) {
      const it = shown[hl]
      details.innerHTML = ''
      if (it) {
        details.append(el('strong', {}, it.name))
        if (it.location) details.append(pathButtons(it))
        if (it.desc) details.append(el('small', { class: 'd' }, it.desc))
        const hint = locations.get(it.id)?.[0]?.hint
        if (hint) details.append(el('small', { class: 'ux-context' }, hint))
      }
      details.scrollTop = 0
    }
    const h = list.querySelector('.hl')
    if (h) h.scrollIntoView({ block: 'nearest' })
  }

  function pathButtons(it) {
    return el(
      'span',
      { class: 'pl-paths' },
      locations.get(it.id).map(path =>
        el(
          'button',
          {
            type: 'button',
            class: 'pl-path',
            tabindex: navigation ? '0' : '-1',
            title: 'הצגת הקבוצה בסרגל בלי הפעלת הפקודה · Alt+Enter',
            onmousedown: e => {
              e.preventDefault()
              e.stopPropagation()
            },
            onclick: () => navigate(path)
          },
          path.label
        )
      )
    )
  }

  function resultRow(it, i) {
    const row = el(
      'div',
      {
        id: 'command-' + i,
        'data-result': navigation ? it.id : null,
        role: 'option',
        'aria-selected': String(i === hl),
        class: 'pl-item' + (i === hl ? ' hl' : '')
      },
      el('span', { class: 'g' }, it.group),
      el(
        'span',
        { class: 'n' },
        it.name,
        i === hl && it.location
          ? details
            ? el('span', { class: 'pl-sr-location' }, it.location)
            : pathButtons(it)
          : null,
        !details && navigation && i === hl && locations.get(it.id)?.[0]?.hint
          ? el('small', { class: 'ux-context' }, locations.get(it.id)[0].hint)
          : null,
        !details && i === hl && it.desc ? el('small', { class: 'd' }, it.desc) : null
      ),
      el('span', { class: 'k' }, it.key || ''),
      navigation && it.location
        ? el(
            'button',
            {
              type: 'button',
              class: 'ux-show',
              tabindex: i === hl ? '0' : '-1',
              'aria-label': 'הצגה בסרגל בלי הפעלה — ' + it.name,
              title: locations.get(it.id)[0].hint || locations.get(it.id)[0].label,
              onmousedown: e => {
                e.stopPropagation()
                e.preventDefault()
              },
              onclick: () => navigate(locations.get(it.id)[0])
            },
            'הצג בסרגל'
          )
        : null,
      starOf(it)
    )
    row.addEventListener('mousedown', e => {
      e.preventDefault()
      choose(it)
    })
    return row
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
  function navigate(path) {
    if (navigation && (!path || path.hint)) {
      status.textContent = path?.hint || 'לפעולה זו אין מיקום בסרגל הנוכחי'
      inp.focus()
      return
    }
    close()
    events.emit('reveal-command', path)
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
    if (mode === 'map' && e.key !== 'Escape' && e.key !== 'F2') {
      // במפה אין שורה מסומנת: Enter וחץ למטה עוברים לכלי הראשון ולא מפעילים פקודה שלא רואים
      if (e.key === 'Enter' || e.key === 'ArrowDown') {
        e.preventDefault()
        map.grid.querySelector('[data-action]')?.focus()
      }
      return
    }
    if (e.key === 'ArrowDown') {
      hl = Math.max(0, Math.min(hl + 1, shown.length - 1))
      render()
      e.preventDefault()
    } else if (e.key === 'ArrowUp') {
      hl = Math.max(hl - 1, 0)
      render()
      e.preventDefault()
    } else if (e.key === 'Tab' && !lab) {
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
      const target = shown[hl]
      if (e.altKey) {
        const path = locations.get(target?.id)?.[0]
        if (path || (navigation && target)) navigate(path)
      } else if (target) choose(target)
      e.preventDefault()
    } else if ((e.key === 'd' || e.key === 'D' || e.key === 'ג') && e.ctrlKey) {
      if (shown[hl]) toggleFav(shown[hl])
      e.preventDefault()
    } else if (e.key === 'Escape' || e.key === 'F2') {
      close()
      e.preventDefault()
      e.stopPropagation()
    }
  })
  if (lab)
    box.addEventListener('keydown', e => {
      if (e.defaultPrevented) return
      if (e.key === 'Escape' || e.key === 'F2') {
        e.preventDefault()
        e.stopPropagation()
        close()
        return
      }
      if (e.key === 'Tab') {
        const actions = navigation
          ? [list.querySelector('.hl .ux-show'), ...(details || list).querySelectorAll('.pl-path')].filter(Boolean)
          : []
        const nodes =
          mode === 'map'
            ? [inp, ...modeButtons, ...map.nav.children, ...map.grid.querySelectorAll('button:not(:disabled)')]
            : [inp, ...actions, ...modeButtons, groupPick]
        const i = nodes.indexOf(document.activeElement)
        e.preventDefault()
        nodes[(i + (e.shiftKey ? -1 : 1) + nodes.length) % nodes.length].focus()
      }
    })
  back.addEventListener('mousedown', e => {
    if (e.target === back) close()
  })
  render()
  inp.focus()
}
