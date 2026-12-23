// הסידור הקבוע של הסרגל (visualPlaces): לכל פקודה מקום אחד, שום פקודה לא נעלמת, העריכות האישיות נשמרות,
// והדגשת מילים ראשונות בלחיצה אחת – מילה אחת כברירת מחדל
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { TextSelection } = await import('prosemirror-state')
const F = await import('ky/src/io/fileops.js')
const C = await import('ky/src/ui/shell/ribbon/custom.js')
const { visibleGroups, itemCommands } = await import('ky/src/ui/shell/ribbon/groups.js')
const w = (ms = 120) => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
F.addTab(
  F.makeTab(
    N.doc.create(null, [
      N.paragraph.create({ id: 'p' }, schema.text('ועיקר הדברים כך הוא. והמשך')),
      N.paragraph.create({ id: 'd', style: 'dibur' }, schema.text('פתיחה של סגנון'))
    ]),
    newDocMeta('ד')
  )
)
await w(400)
const context = ['i_img', 'i_tbl', 'i_tlay']
const where = () => {
  const at = {}
  for (const t of C.visibleTabs())
    for (const g of visibleGroups(t.id, t.groups, app.prefs))
      if (!context.includes(g.id))
        for (const id of new Set(g.items.flatMap(itemCommands))) if (id !== '-') (at[id] ||= []).push(g.id)
  return at
}
const set = async on => {
  app.prefs.visualPlaces = on
  app.applyTheme()
  app.emit('ribbon')
  await w()
}
const o = {}
await set(false)
const old = where()
o.oldGroups = C.visibleTabs().find(t => t.id === 'torah').groups.length
await set(true)
const now = where()
o.lost = Object.keys(old).filter(id => !now[id])
o.twice = Object.fromEntries(Object.entries(now).filter(([, g]) => g.length > 1))
o.torah = C.visibleTabs()
  .find(t => t.id === 'torah')
  .groups.map(g => g.id + ' ' + g.name)

// הלשונית התורנית: כפתור קטן עם סמל ושם לידו
app.prefs.ribbonTab = 'torah'
app.emit('ribbon')
await w()
const btn = id => document.querySelector('.ribbon [data-cmd="' + id + '"]')
const named = id => {
  const b = btn(id)
  const label = b?.querySelector('.lbl')
  return !!b?.querySelector('.ic-s') && !!label?.textContent && getComputedStyle(label).display !== 'none'
}
o.named = ['indent2', 'first_indent', 'hanging_indent', 'last_center', 'lead_first', 'lead_more', 'mark_source'].filter(
  id => !named(id)
)
const v = app.view
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3)))
const bold = () => [...app.view.dom.querySelectorAll('p .lead')].map(x => x.textContent.trim())
o.styleBold = bold() // הסגנון "דיבור המתחיל" – מילה אחת
btn('lead_first').click()
await w()
o.first = bold()
btn('lead_more').click()
await w()
o.more = bold()
btn('lead_until').click()
await w()
o.until = bold()
btn('lead_first').click()
await w()
o.back = bold()
btn('lead_first').click()
await w()
o.toggledOff = bold()

// חלונית מספור הכותרות
const panelBtn = document.querySelector('.ribbon [data-panel=hnum]')
panelBtn.click()
await w()
o.panel = document.querySelectorAll('.ribbon-panel select').length
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
o.panelClosed = !document.querySelector('.ribbon-panel')

// עריכה אישית: קבוצה שהמשתמש שינה אינה מתפרקת, ותפריט שערך נשאר
app.prefs.ribbonCustom = {
  groups: { t_letters: { name: 'האותיות שלי' } },
  menus: { 'i_refs/מפתח': { items: ['index_mark'], base: ['index_mark'] } }
}
app.emit('ribbon')
await w()
const groups = () => C.visibleTabs().flatMap(t => t.groups)
o.keptGroup = groups().find(g => g.id === 't_letters')?.name
o.keptOnce = groups().filter(g => g.items.flatMap(itemCommands).includes('letter_big')).length
o.keptMenu = groups()
  .find(g => g.id === 'i_refs')
  .items.some(i => i.mid === 'i_refs/מפתח')
C.resetAll()
await set(false)
o.offAgain = JSON.stringify(where()) === JSON.stringify(old)
await set(true)
return o
