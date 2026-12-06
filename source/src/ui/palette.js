// פלטת פקודות (F2)
import { el, stripNikud } from '../util.js'
import { app } from '../ctx.js'
import { commands, runCommand, shortcutMap, setStyle } from '../commands.js'
import { keyName } from '../editor/notes.js'

export function openPalette() {
  if (document.querySelector('.palette')) return
  const keys = shortcutMap()
  const keyOf = id => { const e = Object.entries(keys).find(([, v]) => v === id); return e ? keyName(e[0]) : '' }
  const items = []
  for (const s of app.meta.systems) items.push({ id: 'note:' + s.id, name: 'ביאור: ' + s.name + ' (פתיחה/סגירה)', group: 'הערות', key: keyName(s.key) })
  for (const c of commands.values()) items.push({ id: c.id, name: c.name, group: c.group, key: keyOf(c.id) })
  for (const [id, s] of Object.entries(app.meta.styles.para)) if (id !== 'note') items.push({ id: 'style:' + id, name: 'סגנון פסקה: ' + s.name, group: 'סגנונות' })
  const back = el('div', { class: 'dlg-back', style: { background: 'rgba(0,0,0,.12)' } })
  const inp = el('input', { type: 'text', placeholder: 'הקלד שם פקודה… (למשל: הערה, כותרת, שמירה, עימוד)' })
  const list = el('div', { class: 'pl-list' })
  const box = el('div', { class: 'palette' }, inp, list)
  back.append(box)
  document.body.append(back)
  const view = app.activeView()
  let hl = 0, shown = []
  const recent = app.prefs.recentCmds || []
  function render() {
    const q = stripNikud(inp.value.trim()).split(/\s+/).filter(Boolean)
    shown = items.filter(it => q.every(w => (it.name + ' ' + it.group + ' ' + it.id).includes(w)))
    if (!q.length) shown.sort((a, b) => { const ia = recent.indexOf(a.id), ib = recent.indexOf(b.id); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) })
    hl = Math.min(hl, Math.max(0, shown.length - 1))
    list.innerHTML = ''
    shown.slice(0, 80).forEach((it, i) => {
      const row = el('div', { class: 'pl-item' + (i === hl ? ' hl' : '') }, el('span', { class: 'g' }, it.group), el('span', {}, it.name), el('span', { class: 'k' }, it.key || ''))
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
    else if (e.key === 'Enter') { if (shown[hl]) choose(shown[hl]); e.preventDefault() }
    else if (e.key === 'Escape' || e.key === 'F2') { close(); e.preventDefault() }
  })
  back.addEventListener('mousedown', e => { if (e.target === back) close() })
  render()
  inp.focus()
}
