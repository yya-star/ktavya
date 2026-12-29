import { commands } from '../../../commands.js'
import { visibleGroups, itemCommands } from './groups.js'
import { modernArrangement } from './arrangement.js'
import { groupHint } from './selection.js'

export function commandPaths(tabs, prefs, systems = []) {
  const paths = new Map()
  const hidden = new Set(prefs.ribbon.hidden)
  const navigation = prefs.uxNavigation !== false
  for (const tab of tabs)
    for (const group of visibleGroups(tab.id, tab.groups, prefs)) {
      const hint = navigation && !modernArrangement(prefs) ? groupHint(group.id) : ''
      for (const item of group.items) {
        const picker = navigation && ['@notes', '@notesbig', '@addnote'].includes(item)
        const ids = picker ? systems.filter(s => !s.nestedOnly).map(s => 'note:' + s.id) : itemCommands(item)
        for (const id of ids) {
          if ((!picker && !commands.has(id)) || hidden.has(id)) continue
          const entries = paths.get(id) || []
          if (entries.some(e => e.tab === tab.id && e.group === group.id)) continue
          const path = {
            tab: tab.id,
            group: group.id,
            label: [tab.name, group.name, item.menu].filter(Boolean).join(' › '),
            ...(hint ? { hint } : {})
          }
          if (picker && group.id === 'n_add') entries.unshift(path)
          else entries.push(path)
          paths.set(id, entries)
        }
      }
    }
  return paths
}
