// One live set of controls across all widths. Remember the selected group per
// tab for this window, without changing the user's customized ribbon order.
import { el } from '../../../util.js'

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
  const selector = el('select', { class: 'ribbon-narrow-groups', 'aria-label': 'קבוצת פקודות' })
  for (const group of groups) selector.append(el('option', { value: group.dataset.g }, group._group.name))
  function choose(id) {
    const current = groups.find(g => g.dataset.g === id) || groups[0]
    selector.value = current.dataset.g
    memory.set(tab, selector.value)
    for (const group of groups) {
      group.classList.toggle('ribbon-narrow-off', group !== current)
      group.classList.remove('va-target')
    }
    root.scrollLeft = 0
  }
  selector.onchange = () => choose(selector.value)
  root.prepend(selector)
  choose(preferred || memory.get(tab) || { home: 'h_font', page: 'l_orientation', layout: 'l_tpl' }[tab])
}
