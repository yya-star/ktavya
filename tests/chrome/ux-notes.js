// הקלטה במסכי הקיצורים והביאורים, התנגשות עם שמירה וחזרה למצב הישן.
const { app } = await import('ky/src/ctx.js')
const { shortcutMap, commands } = await import('ky/src/commands.js')
const previous = app.prefs.uxNotes
const out = {}
const press = (field, key, attrs = {}) =>
  field.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...attrs }))
const saveKey = field => {
  field.click()
  press(field, 'ד', { ctrlKey: true, code: 'KeyS' })
}
app.prefs.uxNotes = true
const dlg = app.ui.settings('keys')
const input = dlg.box.querySelector('[data-shortcut="save_as"]')
input.focus()
const before = input.value
press(input, 'Enter')
out.started = input.classList.contains('rec')
press(input, 'Escape')
out.cancel = dlg.box.isConnected && input.value === before && !input.classList.contains('rec')
input.click()
out.tab = press(input, 'Tab') && input.value === before
input.click()
input.blur()
out.blur = input.value === before && !input.classList.contains('rec')
saveKey(input)
out.command =
  input.value === before &&
  input.closest('tr').querySelector('[role=status]').textContent.includes(commands.get('save').name)
dlg.box.querySelector('[data-topic=systems]').click()
const note = dlg.box.querySelector('.sys-form .keyin')
const original = note.value
saveKey(note)
out.note = note.value === original && shortcutMap()['Mod-s'] === 'save'
out.warning = note.parentElement.querySelector('[role=status]').textContent.includes(commands.get('save').name)
dlg.close()
app.prefs.uxNotes = false
const legacy = app.ui.settings('systems')
saveKey(legacy.box.querySelector('.sys-form .keyin'))
out.legacy = shortcutMap()['Mod-s'].startsWith('note:')
legacy.box.querySelector('.dlg-foot button:not(.pri)').click()
await Promise.resolve()
app.prefs.uxNotes = previous
app.savePrefs()
out.restored = shortcutMap()['Mod-s'] === 'save'
return out
