// פקודות של תוספים: נרשמות כפקודות רגילות של רושם (F2, קיצור מקשים, עיצוב הסרגל), ומופיעות בלשונית
// "תוספים" ברצועה – קבוצה לכל תוסף. הרצה שולחת לתוסף אירוע command; הדף שלו נטען אם צריך.
import { commands } from '../commands/registry.js'
import { invalidateKeys } from '../commands/keys.js'
import { userPrefs } from '../ctx/prefs.js'
import { events } from '../ctx/events.js'
import { installedPlugins, onPluginsChanged } from './store.js'
import { sendToPlugin } from './host.js'

const PREFIX = 'plg.'
const escape = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** סמל: קובץ תמונה מהתוסף, או עד שלושה תווים */
function iconHtml(p, icon) {
  const file = icon && Object.hasOwn(p.files, icon) ? p.files[icon] : null
  if (file != null && /\.(svg|png|jpe?g|gif|webp)$/i.test(icon)) {
    const src = file.startsWith('data:') ? file : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(file)
    return `<img class="plg-icon" src="${escape(src)}" alt="">`
  }
  return escape([...(icon || '◆')].slice(0, 3).join(''))
}

export const pluginCommandId = (pid, cid) => PREFIX + pid + '.' + cid

export function installPluginCommands() {
  for (const id of [...commands.keys()]) if (id.startsWith(PREFIX)) commands.delete(id)
  const over = userPrefs.prefs?.keys || {}
  const taken = new Set([...commands.values()].map(c => (c.id in over ? over[c.id] : c.key)).filter(Boolean))
  for (const p of installedPlugins()) {
    if (!p.enabled) continue
    for (const c of p.manifest.commands || []) {
      const id = pluginCommandId(p.manifest.id, c.id)
      // קיצור של תוסף לא דורס קיצור קיים
      const key = c.key && !taken.has(c.key) ? c.key : undefined
      if (key) taken.add(key)
      commands.set(id, {
        id,
        name: c.name,
        group: 'תוסף: ' + p.manifest.name,
        icon: iconHtml(p, c.icon),
        key,
        run: () => sendToPlugin(p.manifest.id, 'command', { id: c.id })
      })
    }
  }
  invalidateKeys()
}

/** לשונית "תוספים" ברצועה (null כשאין פקודות לרצועה) */
export function pluginRibbonTab() {
  const groups = installedPlugins()
    .filter(p => p.enabled)
    .map(p => ({
      id: 'plg_' + p.manifest.id,
      name: p.manifest.name,
      plugin: true,
      items: (p.manifest.commands || []).filter(c => c.ribbon).map(c => pluginCommandId(p.manifest.id, c.id) + ':big')
    }))
    .filter(g => g.items.length)
  return groups.length ? { id: 'plugins', name: 'תוספים', groups, hidden: false, user: false } : null
}

onPluginsChanged(() => {
  installPluginCommands()
  events.emit('ribbon')
})
