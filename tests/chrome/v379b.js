// הממשק המוכר, הסרגל ו"קובץ": סדר הלשוניות כמו ב־Word, "כלים תורניים" ב"בית", שמירה וביטול בתחילת השורה,
// "קובץ" כמסך מלא; שום פקודה לא נעלמת, ועריכה אישית של הסרגל נשמרת
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const C = await import('ky/src/ui/shell/ribbon/custom.js')
const { visibleGroups, itemCommands } = await import('ky/src/ui/shell/ribbon/groups.js')
const { runCommand } = await import('ky/src/commands.js')
const wait = (ms = 150) => new Promise(r => setTimeout(r, ms))
const q = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
const o = {}
const set = async change => {
  Object.assign(app.prefs, change)
  app.applyTheme()
  app.emit('ribbon')
  await wait()
}
const context = ['i_img', 'i_tbl', 'i_tlay']
const where = () => {
  const ids = new Set()
  for (const t of C.visibleTabs())
    for (const g of visibleGroups(t.id, t.groups, app.prefs))
      if (!context.includes(g.id)) for (const id of g.items.flatMap(itemCommands)) if (id !== '-') ids.add(id)
  return ids
}
const tabs = () =>
  all('.ribbon-tabs [data-tab]').map(b => (b.classList.contains('rtab-own') ? '* ' : '') + b.textContent)
const groups = () => all('.ribbon .rgroup').map(g => g.dataset.g)
const qa = () => all('.qa-cmds [data-cmd]').map(b => b.dataset.cmd)

await set({ familiarUi: false, ribbonTab: 'home' })
const old = where()
o.oldTabs = tabs()
o.oldQa = qa()
o.oldQaPlace = q('.qa-cmds').parentElement.className

await set({ familiarUi: true, newDocLayout: 'print' })
await app.file.newDoc('plain')
await wait(500)
o.tabs = tabs()
o.home = groups()
o.lost = [...old].filter(id => !where().has(id))
o.qa = qa()
o.qaPlace = q('.brand').nextElementSibling.className
o.gears = all('.qa-gear, .rtab-gear, .qa-cmd[data-cmd=settings]').filter(b => b.getClientRects().length).length
o.toolsOpen = !q('[data-g=h_torah]').classList.contains('ribbon-folded')

// הוספת הערה: הסוג הראשון, ואחר כך הסוג האחרון שנוסף
const notes = () => {
  const list = []
  app.view.state.doc.descendants(n => {
    if (n.type.name === 'note') list.push(docState.sys(n.attrs.sys).name)
  })
  return list
}
app.view.dispatch(app.view.state.tr.insertText('ועיקר הדברים כך הוא', 1))
const write = async () => {
  await wait(300)
  const inner = docState.activeView()
  inner.dispatch(inner.state.tr.insertText('הערה'))
  runCommand('back_to_anchor')
  await wait()
}
q('[data-tool=addnote]').click()
await write()
q('[data-tool=addnote] + .split-more').click()
await wait()
o.noteMenu = all('.menu button, .menu [role=menuitem], .menu .mi')
  .map(b => b.textContent.trim())
  .slice(0, 5)
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
q('body').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
runCommand('note:' + app.meta.systems.find(s => s.name === 'הערות ב׳').id)
await write()
const { TextSelection } = await import('prosemirror-state')
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, 4)))
q('[data-tool=addnote]').click()
await write()
o.notes = notes().sort()

q('[data-g=h_torah] [data-cmd=lead_first]').click()
await wait()
o.lead = all('.paper .lead, .ky-doc .lead').map(x => x.textContent.trim())[0]
o.leadOn = q('[data-g=h_torah] [data-cmd=lead_first]').classList.contains('on')

// צורת הדף על חיבור פתוח, וחזרה למסמך רגיל
const shape = async id => {
  q('[data-tool=pageshape]').click()
  await wait()
  q('.shape-panel [data-shape=' + id + ']').click()
  await wait(600)
  return [app.meta.layout.template, app.meta.settings.plPaginate || '', !!q('.ribbon-panel')]
}
o.shapes = [await shape('mb'), await shape('plain')]
o.notesKept = notes().length

// הערות שוליים כמו ב"הפניות" של Word
await set({ ribbonTab: 'references' })
o.references = groups()
o.footnote = all('[data-g=ref_notes] [data-tool]').map(b => b.dataset.tool + ' ' + b.textContent)

// "קובץ" כמסך מלא
q('[data-tab=file]').click()
await wait()
o.file = {
  tab: app.prefs.ribbonTab,
  side: all('.bs-side button').map(b => b.textContent),
  shapes: all('.backstage [data-shape]').length
}
q('.bs-page[data-page=f_out]').click()
o.file.print = all('.bs-content [data-cmd]').map(b => b.dataset.cmd)
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
o.file.closed = !q('.backstage')
app.prefs.fileScreen = 'off'
q('[data-tab=file]').click()
await wait()
o.file.asTab = !q('.backstage') && app.prefs.ribbonTab
app.prefs.fileScreen = 'auto'

// עריכה אישית נשמרת
app.prefs.ribbonTab = 'home'
app.prefs.ribbonCustom = { groups: { h_indent: { name: 'ההזחות שלי' } } }
app.prefs.qa = ['undo', 'find']
app.emit('qa')
app.emit('ribbon')
await wait()
o.ownGroup = groups().includes('h_indent')
o.indentOnce = all('.ribbon [data-cmd=indent_more]').length
o.ownQa = qa()
C.resetAll()
delete app.prefs.qa

await set({ familiarUi: false })
o.back = [JSON.stringify(tabs()) === JSON.stringify(o.oldTabs), JSON.stringify(qa()) === JSON.stringify(o.oldQa)]
o.backLost = [...old].filter(id => !where().has(id))
return o
