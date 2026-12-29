import { el } from '../../../util.js'
import { cssFont } from '../../../doc/schema.js'
import { row, scope } from '../controls.js'

const remembered = new WeakMap()
export function rememberStyle(meta, kind, id) {
  let state = remembered.get(meta)
  if (!state) remembered.set(meta, (state = new Map()))
  state.set(kind, id)
}

const labels = {
  שם: 'שם הסגנון',
  גודל: 'גודל גופן',
  ריווח: 'ריווח שורות',
  'רווח אחרי': 'רווח אחרי פסקה',
  'מילים מודגשות': 'מילים מודגשות בתחילת הפסקה',
  הבא: 'סגנון הפסקה הבאה',
  'קנה מידה': 'קנה מידה (1 = 100%)'
}
const advanced = new Set(['שורה אחרונה במרכז', 'הזחה מיוחדת', 'מילים מודגשות', 'רווח אחרי', 'הבא'])
const typography = (node, st) => {
  node.style.fontFamily = st.font ? cssFont(st.font) : ''
  node.style.fontSize = Math.max(12, Math.min(16, st.size || 13)) + 'pt'
  node.style.fontWeight = st.bold ? '700' : ''
  node.style.fontStyle = st.italic ? 'italic' : ''
}

// The same controls and callbacks as the compact tables; only their presentation changes.
export function stylePrefs(table, meta, kind, entries) {
  const rows = [...table.rows]
  const heads = [...rows.shift().cells].map(cell => cell.textContent.trim())
  const list = el('div', { class: 'style-pref-list', role: 'group', 'aria-label': 'בחירת סגנון' })
  const picker = el('select', { class: 'style-pref-select', 'aria-label': 'בחירת סגנון' })
  const body = el('div', { class: 'style-pref-body' })
  const controls = []
  let picked = remembered.get(meta)?.get(kind)
  if (!entries.some(e => e.id === picked)) picked = entries[0]?.id
  function choose(id) {
    picked = id
    rememberStyle(meta, kind, id)
    picker.value = id
    for (const c of controls) {
      c.card.hidden = c.entry.id !== id
      c.button.classList.toggle('active', c.entry.id === id)
      c.button.setAttribute('aria-pressed', String(c.entry.id === id))
    }
  }
  function refresh() {
    for (const { entry, name, title, button, option } of controls) {
      name.textContent = title.textContent = option.textContent = entry.name()
      typography(name, entry.style)
      button.title = entry.name()
    }
    if (kind === 'para')
      for (const select of body.querySelectorAll('[data-style-next]'))
        for (const option of select.options) {
          const entry = entries.find(e => e.id === option.value)
          if (entry) option.textContent = entry.name()
        }
  }
  entries.forEach((entry, i) => {
    const rowNode = rows[i]
    const fields = [...rowNode.cells].flatMap((cell, j) => {
      const ctl = cell.firstElementChild
      if (!ctl) return []
      const head = heads[j]
      if (head === 'הבא') ctl.dataset.styleNext = ''
      return [{ head, nodes: row(labels[head] || head, ctl) }]
    })
    const base = fields.filter(f => kind !== 'para' || !advanced.has(f.head))
    const extra = fields.filter(f => kind === 'para' && advanced.has(f.head))
    const form = fs => el('div', { class: 'frm style-pref-grid' }, ...fs.flatMap(f => f.nodes))
    const name = el('span', { class: 'style-pref-name' })
    const title = el('strong', { class: 'sec-summary-name' })
    const button = el('button', { class: 'style-pref-option', type: 'button', onclick: () => choose(entry.id) }, name)
    const option = el('option', { value: entry.id })
    const card = el(
      'div',
      { class: 'sec-card style-pref-card', 'data-section-card': 'style-' + kind + '-' + entry.id },
      el('div', { class: 'style-pref-heading' }, title, scope('doc')),
      form(base),
      extra.length
        ? el('details', { class: 'style-pref-extra' }, el('summary', {}, 'הגדרות פסקה מתקדמות'), form(extra))
        : null
    )
    card.addEventListener('show-card', () => choose(entry.id))
    card.addEventListener('change', refresh)
    list.append(button)
    picker.append(option)
    body.append(card)
    controls.push({ entry, name, title, button, option, card })
  })
  picker.onchange = () => choose(picker.value)
  refresh()
  choose(picked)
  return el('div', { class: 'style-pref-split' }, picker, list, body)
}
