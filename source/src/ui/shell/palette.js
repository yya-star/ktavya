// פלטת פקודות (F2)
import { el, stripNikud } from '../../util.js'
import { app } from '../../ctx.js'
import { commands, runCommand, shortcutMap, setStyle } from '../../commands.js'
import { keyName } from '../../editor/notes.js'
import Fuse from 'fuse'

export function openPalette() {
  if (document.querySelector('.palette')) return
  const keys = shortcutMap()
  const keyOf = id => { const e = Object.entries(keys).find(([, v]) => v === id); return e ? keyName(e[0]) : '' }
  const items = []
  for (const s of app.meta.systems) items.push({ id: 'note:' + s.id, name: 'ביאור: ' + s.name + ' (פתיחה/סגירה)', group: 'הערות', key: keyName(s.key) })
  for (const c of commands.values()) items.push({ id: c.id, name: c.name, group: c.group, desc: c.desc || '', short: c.short || '', key: keyOf(c.id) })
  for (const [id, s] of Object.entries(app.meta.styles.para)) if (id !== 'note') items.push({ id: 'style:' + id, name: 'סגנון פסקה: ' + s.name, group: 'סגנונות' })
  const back = el('div', { class: 'dlg-back', style: { background: 'rgba(0,0,0,.12)' } })
  const inp = el('input', { type: 'text', placeholder: 'שם פעולה או קיצור מקשים…', 'aria-label': 'חיפוש פקודה', role: 'combobox', 'aria-controls': 'command-results', 'aria-expanded': 'true', 'aria-autocomplete': 'list' })
  const list = el('div', { class: 'pl-list', role: 'listbox', id: 'command-results', 'aria-label': 'פקודות' })
  const box = el('div', { class: 'palette' }, inp, list)
  back.append(box)
  document.body.append(back)
  const view = app.activeView()
  let hl = 0, shown = []
  const recent = app.prefs.recentCmds || []
  const normalized = text => stripNikud(text).toLowerCase().replace(/["׳״']/g, '')
  for (const it of items) { it.searchText = normalized([it.name, it.short, it.group, it.key, it.id, it.desc].join(' ')); it.nName = normalized(it.name); it.nShort = normalized(it.short || ''); it.nDesc = normalized(it.desc || '') }
  // 3.0: חיפוש סלחני (Fuse.js) – אחרי ההתאמות המדויקות מוצגות גם פקודות עם שגיאת הקלדה או ניסוח קרוב
  const fuse = new Fuse(items, { keys: [{ name: 'nName', weight: 3 }, { name: 'nShort', weight: 2 }, { name: 'nDesc', weight: 0.6 }], threshold: 0.38, ignoreLocation: true, minMatchCharLength: 2 })
  function render() {
    const q = normalized(inp.value.trim()).split(/\s+/).filter(Boolean)
    shown = items.filter(it => q.every(w => it.searchText.includes(w)))
    if (q.length) {
      const term = q.join(' ')
      const rank = it => normalized(it.key || '') === term || normalized(it.name) === term ? 0 :
        normalized(it.name).includes(term) || normalized(it.short || '').includes(term) ? 1 : 2
      shown.sort((a, b) => rank(a) - rank(b))
      if (term.length >= 3) { const have = new Set(shown); for (const r of fuse.search(term, { limit: 30 })) if (!have.has(r.item)) { r.item.fuzzy = true; shown.push(r.item) } }
    }
    if (!q.length) shown.sort((a, b) => { const ia = recent.indexOf(a.id), ib = recent.indexOf(b.id); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) })
    hl = Math.min(hl, Math.max(0, shown.length - 1))
    list.innerHTML = ''
    if (!shown.length) {
      list.append(el('div', { class: 'pl-empty', role: 'status' }, 'לא נמצאה פקודה מתאימה'))
      inp.removeAttribute('aria-activedescendant')
    } else inp.setAttribute('aria-activedescendant', 'command-' + hl)
    const start = Math.max(0, Math.min(hl - 40, shown.length - 80))
    shown.slice(start, start + 80).forEach((it, offset) => {
      const i = start + offset
      const row = el('div', { id: 'command-' + i, role: 'option', 'aria-selected': String(i === hl), class: 'pl-item' + (i === hl ? ' hl' : '') }, el('span', { class: 'g' }, it.group), el('span', {}, it.name), el('span', { class: 'k' }, it.key || ''))
      row.addEventListener('mousedown', e => { e.preventDefault(); choose(it) })
      list.append(row)
    })
    const h = list.querySelector('.hl'); if (h) h.scrollIntoView({ block: 'nearest' })
  }
  function close() { back.remove(); try { view.focus() } catch (e) { } }
  function choose(it) {
    close()
    app.prefs.recentCmds = [it.id, ...recent.filter(x => x !== it.id)].slice(0, 12); app.savePrefs()
    setTimeout(() => { if (it.id.startsWith('style:')) setStyle(it.id.slice(6)); else runCommand(it.id) }, 10)
  }
  inp.addEventListener('input', () => { hl = 0; render() })
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { hl = Math.min(hl + 1, shown.length - 1); render(); e.preventDefault() }
    else if (e.key === 'ArrowUp') { hl = Math.max(hl - 1, 0); render(); e.preventDefault() }
    else if (e.key === 'Tab') { e.preventDefault(); close() }
    else if (e.key === 'End' && e.ctrlKey) { hl = Math.max(0, shown.length - 1); render(); e.preventDefault() }
    else if (e.key === 'Home' && e.ctrlKey) { hl = 0; render(); e.preventDefault() }
    else if (e.key === 'Enter') { if (shown[hl]) choose(shown[hl]); e.preventDefault() }
    else if (e.key === 'Escape' || e.key === 'F2') { close(); e.preventDefault() }
  })
  back.addEventListener('mousedown', e => { if (e.target === back) close() })
  render()
  inp.focus()
}
