// Shared presentation model for the ribbon, tool map and F2. Never mutate saved customizations.
import { commands } from '../../../commands.js'
import { singleGroup } from './compact.js'
import { splitCommands, widgetCommands } from './catalog.js'

export function itemCommands(item) {
  if (typeof item !== 'string') return item.items
  const token = item.split(':')[0]
  if (token === '|') return []
  return token.startsWith('@') ? widgetCommands[token.slice(1)] || [] : [token, ...(splitCommands[token] || [])]
}

export function orderedGroups(groups, order) {
  const rank = id => {
    const index = order.indexOf(id)
    return index < 0 ? Infinity : index
  }
  return [...groups].sort((a, b) => rank(a.id) - rank(b.id))
}

export const isNotesGroup = g => g.items.some(it => it === '@notes' || it === '@notesbig')
export function visibleGroups(tab, groups, prefs) {
  const arranged = organize(tab, groups, prefs)
  const sorted = orderedGroups(arranged, prefs.ribbon.order?.[tab] || [])
  const showNotes = prefs.noteStrip === 'off' || singleGroup()
  const visible = sorted.filter(g => showNotes || g.id !== 'h_notes')
  if (prefs.notesSide !== 'right') return visible
  return [...visible.filter(isNotesGroup), ...visible.filter(g => !isNotesGroup(g))]
}

function organize(tab, groups, prefs) {
  const hidden = prefs.ribbon.hidden
  const live = id => commands.has(id) && !hidden.includes(id)
  const result = groups
    .filter(g => !hidden.includes(g.id))
    .map(g => ({ ...g, items: g.items.filter(i => typeof i === 'string' || i.items.some(live)) }))
  if (!prefs.ribbon.order?.[tab]?.length)
    result.sort((a, b) => (a.displayOrder ?? Infinity) - (b.displayOrder ?? Infinity))
  if (tab !== 'home') return result
  const find = id => result.find(g => g.id === id)
  const edited = id => prefs.ribbonCustom?.groups?.[id] || prefs.ribbon.order?.home?.includes(id)
  for (const [from, to, name] of [
    ['h_lists', 'h_para', 'רשימות וסדר'],
    ['h_format', 'h_font', 'החלת עיצוב']
  ]) {
    const source = find(from),
      target = find(to)
    if (
      !source ||
      !target ||
      edited(from) ||
      edited(to) ||
      source.items.some(i => i.mid && prefs.ribbonCustom?.menus?.[i.mid])
    )
      continue
    const items = source.items.flatMap(itemCommands).filter(live)
    if (items.length) target.items.push({ menu: name, items, big: false, icon: '', named: false })
    result.splice(result.indexOf(source), 1)
  }
  return result
}
