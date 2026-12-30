// שינוי עיצוב מסרגל הבית ומחלון הגופן ללא איבוד הבחירה
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
const q = s => document.querySelector(s)
const wait = (ms = 160) => new Promise(resolve => setTimeout(resolve, ms))
const key = (n, key, props = {}) =>
  n.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...props }))
const shortcut = letter => key(document.activeElement, letter, { code: 'Key' + letter, ctrlKey: true, shiftKey: true })
const o = {}
await app.file.newDoc('plain')
const v = app.view
v.dispatch(v.state.tr.insertText('בדיקת גופנים במסמך', 1))
const select = async to => {
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1, to)))
  v.focus()
  await wait(250)
}
const mark = (name, pos = 1) => v.state.doc.nodeAt(pos)?.marks.find(m => m.type.name === name)?.attrs
const size = () => q('.ribbon [data-k=size]')
const font = () => q('.ribbon select[data-k=font]')
await select(6)
const start = size().value
const { selectedFont } = await import('ky/src/ui/fontselection.js')
const schema = v.state.schema
const paragraph = schema.nodes.paragraph.create({}, schema.text('פסקה ארוכה '.repeat(30)))
const large = schema.nodes.doc.create(null, Array(200).fill(paragraph))
const largeLook = selectedFont(
  { doc: large, selection: TextSelection.create(large, 1, large.content.size - 1) },
  paragraph,
  true,
  true
)
o.uniform = largeLook.family === font().value && String(largeLook.pt) === start && !largeLook.mixedBold
const original = v.state.doc
shortcut('F')
await wait()
const search = () => q('.fp-office .fp-search')
o.preview = q('.fp-preview')?.textContent === 'בדיקת'
const first = q('.fp-active')?.dataset.f
key(search(), 'ArrowDown')
o.arrows = q('.fp-active')?.dataset.f !== first && v.state.doc.eq(original)
key(search(), 'Escape')
o.cancel = v.hasFocus() && v.state.doc.eq(original) && !search()
const find = text => {
  search().value = text
  search().dispatchEvent(new Event('input', { bubbles: true }))
  key(search(), 'Enter')
}
shortcut('F')
find('zz_no_such_font')
o.noMatch = !!search() && v.state.doc.eq(original)
find('David Libre')
await wait()
o.font = mark('font')?.family === 'David Libre' && !mark('font', 7) && v.hasFocus()
shortcut('F')
o.recent =
  q('.fp-row').dataset.f === 'David Libre' && document.querySelectorAll('.fp-row[data-f="David Libre"]').length === 1
key(search(), 'Escape')
q('.rtab[data-tab=insert]').click()
v.focus()
shortcut('P')
o.sizeFocus = document.activeElement === size()
size().value = '18abc'
key(size(), 'Enter')
o.invalid = !mark('size') && document.activeElement === size()
key(size(), 'Escape')
o.restore = v.hasFocus() && size().value === start
shortcut('P')
size().value = '17,5'
key(size(), 'Enter')
await wait()
o.decimal = mark('size')?.pt === 17.5 && !mark('size', 7)
await select(11)
o.mixed = font().selectedIndex === -1 && size().value === ''
await select(6)
const saved = v.state.doc
runCommand('font_dialog')
await wait()
const dlg = () => q('.office-font')
const picker = () => q('.office-font [data-font-picker]')
o.dialog =
  picker().value === 'David Libre' &&
  q('.office-font input[type=number]').value === '17.5' &&
  q('.office-font .ky-doc span').textContent === 'בדיקת'
picker().dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
key(search(), 'Escape')
o.nested = !!dlg() && !search()
const change = () => {
  q('.office-font .office-effects input').click()
  q('.office-font [data-ink="#1d4e89"]').click()
  q('.office-font .tab2:nth-child(2)').click()
  q('.office-font [data-gap="1"]').click()
}
change()
q('.office-font .dlg-x').click()
await wait()
o.untouched = v.state.doc.eq(saved)
runCommand('font_dialog')
await wait()
change()
q('.office-font .pri').click()
await wait()
o.advanced =
  mark('color')?.color === '#1d4e89' && mark('letterspace')?.pt === 1 && !mark('color', 7) && !mark('letterspace', 7)
await select(11)
shortcut('P')
size().value = '19'
key(size(), 'Enter')
await wait()
o.onlyFontMixed = font().selectedIndex === -1 && size().value === '19'
runCommand('font_dialog')
await wait()
o.mixedStyle = q('.office-font .office-effects input').indeterminate && !q('.font-colors button[aria-pressed=true]')
q('.office-font .dlg-x').click()
await wait()
app.prefs.officeRibbon = false
app.emit('ribbon')
await wait()
runCommand('font_dialog')
await wait()
o.classic = !!q('.dlg') && !dlg() && !q('.font-colors')
return o
