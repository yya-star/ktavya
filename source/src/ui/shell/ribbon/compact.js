import { officeRibbon } from './places.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { el } from '../../../util.js'

// בקבוצות המוכרות פעולות יומיומיות נשארות נגישות גם כשיש מקום לקבוצה אחת בלבד.
const QUICK_GROUPS = {
  home: ['h_clip', 'h_font', 'h_para', 'h_style', 'h_edit', 'h_torah'],
  insert: ['i_pages', 'i_obj', 'i_refs'],
  page: ['l_orientation', 'l_sections', 'l_spacing'],
  notes: ['n_add', 'n_nav', 'n_cfg']
}
export const singleGroup = () => window.matchMedia('(max-width: 779px)').matches
export function tabPicker(tabs, selected, onSelect) {
  const picker = el('select', { class: 'ribbon-narrow-tabs', 'aria-label': 'בחירת לשונית' })
  for (const tab of tabs) picker.append(el('option', { value: tab.id }, tab.name))
  picker.value = selected
  picker.onchange = () => onSelect(picker.value)
  return picker
}
export function groupPicker(root, tab, preferred, memory) {
  const groups = Array.from(root.children).filter(g => g.dataset.g)
  if (!groups.length) return
  const quickIds = officeRibbon(userPrefs.prefs) ? QUICK_GROUPS[tab] || [] : []
  const direct = groups.filter(g => quickIds.includes(g.dataset.g))
  const remaining = groups.filter(g => !direct.includes(g))
  const selector = el('select', { class: 'ribbon-narrow-groups', 'aria-label': 'קבוצת פקודות' })
  const quick = el('div', { class: 'office-quick', role: 'group', 'aria-label': 'קבוצות שכיחות' })
  if (direct.length && remaining.length) {
    selector.append(el('option', { value: '', disabled: true }, 'עוד כלים…'))
  }
  for (const group of remaining) selector.append(el('option', { value: group.dataset.g }, group._group.name))
  for (const g of direct) {
    quick.append(
      el(
        'button',
        {
          type: 'button',
          'data-pick': g.dataset.g,
          onmousedown: e => e.preventDefault(),
          onclick: () => choose(g.dataset.g)
        },
        g._group.name
      )
    )
  }
  function choose(id) {
    const current = groups.find(g => g.dataset.g === id) || groups[0]
    const selected = current.dataset.g
    selector.value = direct.includes(current) ? '' : selected
    for (const b of quick.children) b.setAttribute('aria-pressed', String(b.dataset.pick === selected))
    memory.set(tab, selected)
    for (const group of groups) {
      group.classList.toggle('ribbon-narrow-off', group !== current)
      group.classList.remove('va-target')
    }
    root.scrollLeft = 0
  }
  selector.onchange = () => selector.value && choose(selector.value)
  if (remaining.length) root.prepend(selector)
  if (direct.length) root.prepend(quick)
  choose(preferred || memory.get(tab) || { home: 'h_font', page: 'l_orientation', layout: 'l_tpl' }[tab])
}
