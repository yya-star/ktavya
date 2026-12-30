// איתור פקודה בלי הפעלה, הסבר כשהבחירה אינה מתאימה, וחזרה לסדר הקודם.
const { app } = await import('ky/src/ctx.js')
const { openPalette } = await import('ky/src/ui/shell/palette.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { TextSelection } = await import('prosemirror-state')
const meta = newDocMeta()
const para = schema.nodes.paragraph.create({ id: 'one' }, schema.text('בדיקה'))
addTab(makeTab(schema.nodes.doc.create(null, [para]), meta))
const wait = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
const q = selector => document.querySelector(selector)
const tabs = () => [...document.querySelectorAll('.ribbon-tabs [data-tab]')].map(b => b.dataset.tab)
const search = text => {
  const input = q('.palette input')
  input.value = text
  input.dispatchEvent(new Event('input'))
  return q('.palette .hl')?.dataset.result
}
const key = (key, options = {}) =>
  q('.palette input').dispatchEvent(new KeyboardEvent('keydown', { key, ...options, bubbles: true, cancelable: true }))
const out = {}
const view = app.view
const before = view.state.doc
app.prefs.ribbonArrangement = 'previous'
app.prefs.ribbonTab = 'home'
app.prefs.ribbonCollapsed = false
app.emit('ribbon')
await wait()
out.tabs = tabs().join(',')
out.overflow = []
for (const id of tabs()) {
  app.prefs.ribbonTab = id
  app.emit('ribbon')
  await wait()
  const ribbon = q('.ribbon')
  if (ribbon.scrollWidth > ribbon.clientWidth + 2) out.overflow.push(id)
}
q('.ux-find-command').click()
out.nested = search('הערה בתוך הערה')
out.reviewer = search('הערת מגיה')
out.remove = search('מחיקת קישור')
out.unrelatedDelete = !!q('[data-result="note_delete"]')
key('Tab')
out.showFocus = document.activeElement === q('.palette .hl .ux-show')
document.activeElement.click()
await wait()
out.direct = !!q('[data-g=i_refs].va-target [data-cmd=link_remove]') && !q('.palette')
openPalette()
search('שני טורים')
key('Enter', { altKey: true })
out.hint = app.prefs.ribbonTab === 'insert' && !!q('.palette [role=status].ux-context')?.textContent
key('Escape')
view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 4)))
openPalette()
search('שני טורים')
key('Enter', { altKey: true })
await wait()
out.revealed = !!q('[data-g=l_cols].va-target') && !q('.palette')
out.unchanged = view.state.doc.eq(before) && view.state.selection.from === 1 && view.state.selection.to === 4
app.prefs.uxNavigation = false
app.emit('ribbon')
out.old = tabs().includes('headings') && !q('.ux-find-command') && !document.body.classList.contains('ux-navigation')
return out
