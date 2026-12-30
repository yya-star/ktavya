// רצועת הכלים, עיצוב הבחירה והחזרה לסידור השמור
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { TextSelection } = await import('prosemirror-state')
const { runCommand } = await import('ky/src/commands.js')
const wait = (ms = 150) => new Promise(r => setTimeout(r, ms))
const q = s => document.querySelector(s)
const o = {}
F.addTab(
  F.makeTab(
    S.nodes.doc.create(null, S.nodes.paragraph.create({ id: 'p' }, S.text('מילה נוספת'))),
    M.newDocMeta('בדיקה')
  )
)
await wait(450)
const show = async tab => {
  app.prefs.ribbonTab = tab
  app.emit('ribbon')
  await wait()
}
await show('home')
const ribbon = JSON.stringify(app.prefs.ribbonCustom)
o.order = [...document.querySelectorAll('.ribbon [data-g]')].map(g => g.dataset.g).join()
o.samples = !!q('.sg-card .office-sample')
const view = app.view
view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 5)))
const has = (name, pos = 1) => view.state.doc.nodeAt(pos)?.marks.find(m => m.type.name === name)
const pick = async (id, text) => {
  q('.ribbon [data-cmd=mark_' + id + '] + .split-more').click()
  await wait()
  const b = [...document.querySelectorAll('.menu *')].find(n => n.textContent.trim() === text)
  if (!b) return false
  b.click()
  await wait()
  return true
}
o.underline = (await pick('underline', 'גלי')) && has('underline')?.attrs.kind === 'wavy' && !has('underline', 6)
o.strike = (await pick('strike', 'כפול')) && !!has('strike')?.attrs.double
q('.ribbon [data-paint=color] + .split-more').click()
await wait()
const more = [...document.querySelectorAll('.menu *')].find(n => n.textContent.trim() === 'צבעים נוספים…')
more?.click()
await wait()
const color = q('.office-color input')
if (color) {
  color.value = '#2367aa'
  color.closest('.dlg').querySelector('.pri').click()
  await wait()
}
o.color = has('color')?.attrs.color === '#2367aa' && !has('color', 6)
runCommand('font_dialog')
await wait()
q('.office-effects input').click()
q('.office-font .pri').click()
await wait()
o.bold = !!has('bold') && !has('bold', 6)
runCommand('para_dialog')
await wait()
const alignment = [...document.querySelectorAll('.layout-paragraph select')].find(
  s => s.querySelector('option[value=center]') && s.querySelector('option[value=justify]')
)
if (alignment) {
  alignment.value = 'center'
  alignment.dispatchEvent(new Event('change', { bubbles: true }))
}
o.preview = q('.office-para-preview')?.style.textAlign === 'center'
q('.layout-paragraph .dlg-x').click()
await wait()
o.cancel = !view.state.doc.firstChild.attrs.align
await show('design')
o.design = !!q('.ribbon [data-g=d_gallery]') && !!q('.ribbon [data-cmd=style_manager]')
app.prefs.officeRibbon = false
await show('design')
o.back =
  app.prefs.ribbonTab === 'home' &&
  !q('.sg-card .office-sample') &&
  !q('.rtab[data-tab=design]') &&
  !q('.ribbon [data-cmd=mark_underline] + .split-more')
app.prefs.officeRibbon = true
await show('home')
o.restored = !!q('.rtab[data-tab=design]') && ribbon === JSON.stringify(app.prefs.ribbonCustom)
return o
