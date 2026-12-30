import { commands, runCommand, shortcutMap } from '../commands.js'
import { keyName } from '../editor/notes.js'
import { cmdIcon } from './icons.js'
import { wordCommandLimit } from '../commands/availability.js'
import { docState } from '../ctx/doc.js'

const NATIVE_KEYS = { cut: 'Mod-x', copy: 'Mod-c', paste: 'Mod-v', select_all: 'Mod-a' }
export function commandMenuItem(id, options = {}) {
  const c = commands.get(id)
  if (!c) return null
  const key = Object.entries(options.keys || shortcutMap()).find(([, v]) => v === id)?.[0] || NATIVE_KEYS[id]
  const state = options.state || docState.activeView()?.state
  let checked
  if (options.check !== false && c.active && state) {
    try {
      checked = !!c.active(state)
    } catch {
      checked = false
    }
  }
  const limit = options.limit === false ? '' : wordCommandLimit(id, docState)
  return {
    label: options.label || c.name,
    commandId: id,
    icon: options.icon ?? cmdIcon(c),
    key: key ? keyName(key.replace(/-[a-z]$/, x => x.toUpperCase())) : '',
    checked,
    disabled: !!options.disabled || !!limit,
    title: limit || c.desc || '',
    note: options.note || '',
    run: options.run || (() => runCommand(id))
  }
}
