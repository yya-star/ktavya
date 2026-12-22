// node --experimental-vm-modules tests/ux/notes.cjs
const assert = require('node:assert/strict')
const { buildModules } = require('./build-modules.cjs')

async function run() {
  const { module: load } = await buildModules()
  const { docState } = await load('ctx/doc')
  const { services } = await load('ctx/services')
  const { userPrefs } = await load('ctx/prefs')
  const { shortcutMap, officeKeyOf, commands } = await load('commands')
  const { keyWarning } = await load('ui/dialogs/settings/keys')
  const { recordKey } = await load('ui/dialogs/controls')
  const { systemMenuItems } = await load('ui/notes/quicknotes')
  const { NotesDesk } = await load('ui/notes/notesdesk')
  const first = { id: 's1', name: 'ביאור ראשון', role: 'foot', key: 'Mod-s' }
  const second = { id: 's2', name: 'ביאור שני', key: 'Mod-2' }
  docState.tab = { meta: { systems: [first, second] } }
  userPrefs.prefs = { keys: {} }
  assert.equal(shortcutMap()['Mod-s'], 'save')
  assert.match(keyWarning('Mod-s', 'note:s1'), new RegExp(commands.get('save').name))
  assert.match(keyWarning('Mod-2', 'save'), /ביאור שני/)
  assert.equal(keyWarning('Mod-2', 'note:s2'), '')
  assert.equal(shortcutMap()['Mod-Shift-2'], 'note:s2')
  assert.equal(officeKeyOf(first), 'Mod-Alt-f')
  userPrefs.prefs.keys.save = 'Mod-Alt-f'
  assert.equal(officeKeyOf(first), null)
  assert.equal(shortcutMap()['Mod-Alt-f'], 'save')
  delete userPrefs.prefs.keys.save
  first.key = second.key
  assert.equal(shortcutMap()['Mod-2'], 'note:s1')
  assert.match(keyWarning('Mod-2', 'note:s2'), /ביאור ראשון/)
  first.key = 'Mod-s'
  assert.ok(systemMenuItems(first).some(item => item.label?.includes('הגדרות')))
  docState.tab.meta.word = {}
  assert.equal(systemMenuItems(first).length, 1)
  delete docState.tab.meta.word

  const seen = []
  const events = {}
  const classes = new Set()
  const input = {
    value: 'Ctrl+2',
    dataset: {},
    classList: { add: k => classes.add(k), remove: k => classes.delete(k), contains: k => classes.has(k) },
    addEventListener: (type, fn) => (events[type] = fn)
  }
  const key = (key, attrs = {}) => {
    let prevented = false
    events.keydown({ key, ...attrs, preventDefault: () => (prevented = true), stopPropagation() {} })
    return prevented
  }
  recordKey(input, k => seen.push(k))
  events.click()
  events.blur()
  assert.equal(input.value, 'Ctrl+2')
  assert.ok(key('Enter'))
  assert.equal(input.dataset.recording, 'true')
  assert.equal(key('Tab', { shiftKey: true }), false)
  assert.equal(input.value, 'Ctrl+2')
  events.click()
  key('Escape')
  assert.equal(input.value, 'Ctrl+2')
  assert.equal(input.dataset.recording, undefined)
  assert.deepEqual(seen, [])
  events.click()
  key('ד', { code: 'KeyS', ctrlKey: true })
  events.click()
  key('Delete')
  assert.deepEqual(seen, ['Mod-s', ''])

  const card = {}
  const desk = { visibleCards: () => [card] }
  assert.equal(NotesDesk.prototype.focusSibling.call(desk, card, 1, 'end'), true)
  assert.equal(NotesDesk.prototype.focusSibling.call(desk, card, 1, 'end', null, true), false)
  const oldTab = docState.tab
  let reveal, focused
  const hidden = { dom: { classList: { contains: () => true } } }
  const filter = { sys: 's1', q: 'סינון' }
  const table = {
    _active: true,
    cards: new Map([['n', hidden]]),
    filt: filter,
    render() {},
    focusCard: item => (focused = item)
  }
  services.toast = (_, actions) => (reveal = actions[0].run)
  userPrefs.savePrefs = () => {}
  docState.view = { state: { doc: { descendants: fn => fn({ type: { name: 'note' }, attrs: { id: 'n' } }, 1) } } }
  NotesDesk.prototype.openFromBody.call(table, 'n')
  assert.equal(table.filt, filter)
  assert.equal(focused, undefined)
  docState.tab = {}
  reveal()
  assert.equal(table.filt, filter)
  docState.tab = oldTab
  reveal()
  assert.equal(table.filt.q, '')
  assert.equal(table.filt.sys, '')
  assert.equal(focused, hidden)
  userPrefs.prefs.uxNotes = false
  assert.equal(shortcutMap()['Mod-s'], 'note:s1')
  assert.equal(keyWarning('Mod-2', 'save'), '')
  recordKey(input, k => seen.push(k))
  events.click()
  assert.equal(key('Tab'), true)
  assert.equal(seen.at(-1), 'Tab')
  console.log('UX notes: shortcuts, conflicts, recording, menu, desk navigation and legacy mode passed')
}
run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
