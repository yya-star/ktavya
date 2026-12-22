import { commands } from '../../../commands.js'
import { visibleGroups, itemCommands } from './groups.js'

export function commandPaths(tabs, prefs) {
  const paths = new Map()
  const hidden = new Set(prefs.ribbon.hidden)
  for (const tab of tabs)
    for (const group of visibleGroups(tab.id, tab.groups, prefs)) {
      for (const item of group.items) {
        const ids = itemCommands(item)
        for (const id of ids) {
          if (!commands.has(id) || hidden.has(id)) continue
          const entries = paths.get(id) || []
          if (entries.some(e => e.tab === tab.id && e.group === group.id)) continue
          entries.push({
            tab: tab.id,
            group: group.id,
            label: [tab.name, group.name, item.menu].filter(Boolean).join(' › ')
          })
          paths.set(id, entries)
        }
      }
    }
  return paths
}
