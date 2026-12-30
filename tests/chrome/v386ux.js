// בדיקת שטח הלחיצה, המקשים ופקדי חלון צר בסרגל המוכר
const { app } = await import('ky/src/ctx.js')
const { runCommand, shortcutMap } = await import('ky/src/commands.js')
const { groupPicker } = await import('ky/src/ui/shell/ribbon/compact.js')
const q = s => document.querySelector(s)
const wait = (ms = 150) => new Promise(r => setTimeout(r, ms))
const key = (target, key, ctrlKey = false) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true, cancelable: true }))
const o = {}
await app.file.newDoc('plain')
app.view.dispatch(app.view.state.tr.insertText('בדיקת רצועה', 1))
app.prefs.ribbonTab = 'home'
app.emit('ribbon')
await wait(400)
const home = '.rtab[data-tab=home]'
q(home).click()
o.single = !app.prefs.ribbonCollapsed
q(home).dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
o.double = !!app.prefs.ribbonCollapsed
const mouse = (event, detail) => q(home).dispatchEvent(new MouseEvent(event, { detail, bubbles: true }))
mouse('click', 1)
mouse('click', 2)
mouse('dblclick', 2)
o.expand = !app.prefs.ribbonCollapsed
if (o.expand) q('.ribbon-toggle').click()
key(document, 'F1', true)
o.shortcut = !app.prefs.ribbonCollapsed
if (!o.shortcut) q('.ribbon-toggle').click()
await wait()
const more = '.sg-side .sg-nav:last-child'
const btn = q(more)
const r = btn.getBoundingClientRect()
o.hit =
  r.width >= 20 &&
  r.height >= 20 &&
  [0.2, 0.5, 0.8].every(x => btn.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height / 2)))
btn.click()
const search = '.sg-pop input[type=search]'
key(q(search), 'ArrowDown')
o.first = document.activeElement === q('.sg-list button')
key(document.activeElement, 'Escape')
o.escape = !q('.sg-pop') && app.view.hasFocus()
q(more).click()
q(search).value = 'כותרת 1'
q(search).dispatchEvent(new Event('input'))
key(q(search), 'Enter')
await wait()
o.apply = !q('.sg-pop') && app.view.state.doc.firstChild.type.name === 'heading'
runCommand('undo')
await wait()
const custom = document.createElement('div')
for (const id of ['h_para', 'my_group', 'h_font']) {
  const group = document.createElement('div')
  group.dataset.g = id
  group._group = { name: id }
  custom.append(group)
}
groupPicker(custom, 'home', null, new Map())
const menu = custom.querySelector('select')
o.custom =
  [...custom.querySelectorAll('button')].map(b => b.dataset.pick).join() === 'h_para,h_font' &&
  menu.options.length === 2 &&
  menu.options[0].disabled
menu.value = 'my_group'
menu.dispatchEvent(new Event('change'))
o.pick = custom.querySelector('[data-g]:not(.ribbon-narrow-off)').dataset.g === 'my_group'
runCommand('para_dialog')
await wait()
const before = q('.office-para-gap input')
before.value = '9'
before.dispatchEvent(new Event('input', { bubbles: true }))
o.preview = q('.office-para-preview').style.paddingBlockStart === '9pt'
key(q('.layout-paragraph .tab2'), 'ArrowLeft')
o.tabs = q('.layout-paragraph .tab2.active').textContent === 'מעברי שורה ועמוד'
q('.layout-paragraph .dlg-x').click()
await wait()
o.cancel = !app.view.state.doc.firstChild.attrs.spaceBefore
runCommand(shortcutMap()['Mod-2'])
await wait(400)
runCommand('back_to_anchor')
await wait(250)
const recent = q('.series-buttons .note-recent')
o.recent = recent?.dataset.sys === 's2' && !app.activeInner
recent?.click()
await wait(400)
o.repeat = app.activeInner?.node?.attrs.sys === 's2'
runCommand('back_to_anchor')
await wait()
app.prefs.officeRibbon = false
app.emit('ribbon')
await wait()
runCommand('para_dialog')
await wait()
o.classic = !!q('.layout-paragraph .topics-box') && !q('.ribbon-toggle') && !q('.office-para-sheet')
return o
