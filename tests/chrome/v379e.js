// עימוד במקום אחד: גלריית צורות הדף, חלון "הגדרות עימוד", "עיצוב מילה ראשונה", והמסמכים הפתוחים בשורה העליונה או מתחת לסרגל
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { runCommand } = await import('ky/src/commands.js')
const { undo } = await import('prosemirror-history')
const L = await import('ky/src/ui/styles/leadword.js')
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms))
const q = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
const o = {}
const set = async change => {
  Object.assign(app.prefs, change)
  app.applyTheme()
  app.emit('ribbon')
  await wait()
}
const back = () => undo(docState.view.state, docState.view.dispatch)
const close = () => all('.dlg-x').forEach(x => x.click())
const rowNames = () => all('.dlg .frm label.l').map(l => l.firstChild?.textContent.trim())

await set({ familiarUi: true, ribbonTab: 'layout', ribbonRows: 0, docTabs: 'title' })
await app.file.newDoc('plain')
await wait(500)

// המסמכים הפתוחים
const tabsAt = () => {
  const tabs = q('.doctabs').getBoundingClientRect()
  return tabs.top >= q('.ribbon').getBoundingClientRect().bottom ? 'below' : 'title'
}
o.tabs = [tabsAt(), !!q('.titlebar .newtab'), q('.docbar').hidden]
o.rows3 = document.body.classList.contains('ribbon-rows-3')
await set({ docTabs: 'below' })
o.tabs.push(tabsAt(), !!q('.docbar .newtab'))
await set({ docTabs: 'title', ribbonRows: 2 })
o.rows2 = !document.body.classList.contains('ribbon-rows-3')
await set({ ribbonRows: 0 })

// הגלריה
const marked = () => all('.shape-cell.on').map(c => c.dataset.shape)
o.cells = all('.shape-cell').map(c => c.dataset.shape + ' ' + c.textContent)
o.marked = [marked()]
q('.shape-cell[data-shape=gemara]').click()
await wait(600)
o.marked.push(marked(), app.meta.layout.template)
back()
await wait(400)
o.marked.push(marked())
q('.shape-more').click()
await wait()
o.panel = {
  on: all('.shape-panel .ss-shape.on').map(c => c.dataset.shape),
  templates: all('.shape-panel select[data-k=template] option').length > 5
}
q('.shape-panel [data-shape=mb]').click()
await wait(600)
o.marked.push(marked())

// "הגדרות עימוד": כל מה שיש בנושא שבהגדרות, מחולק לנושאים
app.ui.settings('layout')
await wait(500)
const before = rowNames()
close()
await wait()
runCommand('layout_settings')
await wait(400)
o.dialog = q('.dlg h2').textContent
o.topics = all('.layout-dlg [data-topic]').map(b => b.textContent)
const now = []
for (const id of all('.layout-dlg [data-topic]').map(b => b.dataset.topic)) {
  q('.layout-dlg [data-topic=' + id + ']').click()
  await wait(80)
  now.push(...rowNames())
}
o.missing = before.filter(n => !now.includes(n))
o.twice = now.filter((n, i) => n && now.indexOf(n) !== i && before.filter(x => x === n).length < 2)
o.preview = all('.ly-preview .ls-sheet').length
q('.layout-dlg [data-topic=shape]').click()
await wait()
const modeField = name => all('.layout-dlg label.l').find(l => l.firstChild?.textContent.trim() === name)
const docMode = () => modeField('צורת העימוד של החיבור')
const defaultMode = () => modeField('חיבור חדש נפתח ב')
const setMode = (label, v) => {
  const select = label.nextElementSibling
  select.value = v
  select.dispatchEvent(new Event('change', { bubbles: true }))
}
const originalDocMode = app.meta.settings.printLayout
const originalNewMode = app.prefs.newDocLayout
o.modeScopes = [docMode()?.querySelector('.scope')?.textContent, defaultMode()?.querySelector('.scope')?.textContent]
setMode(docMode(), originalDocMode === true ? 'torani' : 'print')
await wait()
o.modeLive = app.meta.settings.printLayout === (originalDocMode !== true)
setMode(defaultMode(), originalNewMode === 'print' ? 'torani' : 'print')
o.defaultLive = app.prefs.newDocLayout !== originalNewMode
q('.layout-dlg [data-topic=page]').click()
await wait()
const top = app.meta.layout.page.top
const field = all('.layout-dlg input[type=number]')[0]
field.value = top + 7
field.dispatchEvent(new Event('change'))
o.marginLive = app.meta.layout.page.top === top + 7
all('.layout-dlg .dlg-foot button')
  .find(b => b.textContent === 'שחזור המצב בפתיחה')
  .click()
await wait()
o.marginBack = app.meta.layout.page.top === top
o.modeBack = app.meta.settings.printLayout === originalDocMode && app.prefs.newDocLayout === originalNewMode
close()

// "עיצוב מילה ראשונה"
const view = docState.view,
  { schema } = view.state
const para = (t, attrs = {}) => schema.nodes.paragraph.create(attrs, schema.text(t))
view.dispatch(
  view.state.tr.replaceWith(0, view.state.doc.content.size, [
    para('אמר רבי יוחנן כל האומר.'),
    para('סליק פרקא', { align: 'center' }),
    para('תנו רבנן שלשה דברים.', { lead: 2 })
  ])
)
const leads = () => all('.ky-doc .lead').map(x => [x.textContent, x.style.fontSize, x.style.fontWeight])
const doc0 = JSON.stringify(docState.view.state.doc),
  styles0 = JSON.stringify(app.meta.styles)
const style = app.meta.settings.defaultStyle || 'body'
const f = { scope: style, choice: '1', bold: true, scale: 1.3, skipCentered: true }
o.leadCount = L.applyLeadWord(f)
await wait()
o.leads = leads()
back()
await wait()
o.leadUndo = JSON.stringify(docState.view.state.doc) === doc0 && JSON.stringify(app.meta.styles) === styles0
o.leadAll = L.applyLeadWord({ ...f, skipCentered: false })
o.leadsAll = leads().map(x => x[0])
L.applyLeadWord({ ...f, choice: 'none', skipCentered: false })
await wait()
o.leadOff = leads().length
runCommand('lead_design')
await wait(500)
o.leadDialog = [q('.dlg h2').textContent, all('.dlg select')[0].options.length, !!q('.lead-sample').textContent]
close()

await set({ familiarUi: false })
o.old = [tabsAt(), all('.shape-cell').length, document.body.classList.contains('ribbon-rows-3')]
runCommand('layout_settings')
await wait(400)
o.oldDialog = q('.dlg h2').textContent
close()
await set({ familiarUi: true })
return o
