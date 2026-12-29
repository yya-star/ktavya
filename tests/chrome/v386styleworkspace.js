const { app } = await import('ky/src/ctx.js')
const { StylesPane } = await import('ky/src/ui/styles/stylespane.js')
const { styleCatalog } = await import('ky/src/ui/styles/stylecatalog.js')
const { openStyleManager } = await import('ky/src/ui/styles/stylemanager.js')
const q = s => document.querySelector(s)
const wait = () => new Promise(r => setTimeout(r, 60))
const change = (n, value, type = 'change') => {
  n.value = value
  n.dispatchEvent(new Event(type, { bubbles: true }))
}
const key = (n, k) => n.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const old = { ...app.prefs }
Object.assign(app.prefs, { visualStyles: true, uxSettings: true, officeRibbon: true, visualSettings: true })
await app.file.newDoc('mb')
const schema = __ky.schema
const note = schema.nodes.note.create({ id: 'n-workspace', sys: app.meta.systems[0].id }, schema.text('ביאור לדוגמה'))
const para = schema.nodes.paragraph.create(null, [schema.text('טקסט לבדיקה'), note])
app.view.dispatch(app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, para))
const before = JSON.stringify(app.meta.styles)
const doc = app.view.state.doc
const host = document.createElement('div')
const tools = document.createElement('div'),
  body = document.createElement('div')
host.append(tools, body)
document.body.append(host)
const pane = new StylesPane()
pane.render(tools, body)
const p = s => body.querySelector(s)
const rows = () => [...body.querySelectorAll('.sp-row')]
const o = {}
o.categories = [...p('.sp-kind-filter').options].map(x => x.value)
change(p('.sp-kind-filter'), 'notes')
o.notes = rows().length === styleCatalog().filter(x => x.group === 'notes').length
p('.sp-used input').click()
o.usedNotes = rows().length === 2 && rows().some(r => r.dataset.key === 'n:' + app.meta.systems[0].id)
p('.sp-used input').click()
change(p('.sp-kind-filter'), 'para')
const e = styleCatalog().find(e => e.group === 'para' && e.st.font)
change(p('.sp-search'), e.name + ' ' + e.st.font, 'input')
o.search = rows().some(r => r.dataset.key === 'p:' + e.id)
change(p('.sp-search'), '', 'input')
p('.sp-search').focus()
key(p('.sp-search'), 'ArrowDown')
o.keyboard = document.activeElement === rows()[0]
key(rows()[0], 'End')
o.end = document.activeElement === rows().at(-1) && app.view.state.doc.eq(doc)
host.remove()
openStyleManager('para:body')
await wait()
const m = s => q('.style-manager').querySelector(s)
const tabs = () => [...m('.style-ed-main .inner-tabs').children]
o.tabs = tabs().map(t => t.textContent)
const name = m('[aria-label="שם הסגנון"]')
change(name, 'סגנון בדיקה זמני')
tabs()[1].click()
o.draft =
  name.value === 'סגנון בדיקה זמני' &&
  name.closest('[role=tabpanel]').hidden &&
  JSON.stringify(app.meta.styles) === before &&
  !!m('.sm-status.pending')
tabs()[0].click()
o.return = !name.closest('[role=tabpanel]').hidden && name.value === 'סגנון בדיקה זמני'
m('.sm-save button:not(.pri)').click()
o.revert = JSON.stringify(app.meta.styles) === before
change(m('[aria-label="שם הסגנון"]'), 'סגנון בדיקה מעודכן')
m('.sm-save button.pri').click()
o.apply = app.meta.styles.para.body.name === 'סגנון בדיקה מעודכן' && !m('.sm-status.pending')
change(m('[aria-label="שם הסגנון"]'), JSON.parse(before).para.body.name)
m('.sm-save button.pri').click()
o.restored = app.meta.styles.para.body.name === JSON.parse(before).para.body.name
o.settingsLink = [...m('.sm-footer').querySelectorAll('button')].some(b => b.textContent === 'הגדרות סגנונות')
m('.dlg-x').click()
await wait()
Object.assign(app.prefs, old)
return o
