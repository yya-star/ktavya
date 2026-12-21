// חלון הטורים אחרי עריכת ביאור: חזרה לגוף מאפסת את "עורך ביאור", ומתוך ביאור החלון נפתח על טורי הביאורים
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { emptyDoc } = await import('ky/src/io/fileops/tabs.js')
const { runCommand } = await import('ky/src/commands.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { columnsDialog } = await import('ky/src/ui/dialogs/columns.js')
const o = {}
app.ui.writeLayout('pages')
const meta = newDocMeta()
meta.settings.printLayout = true
meta.layout.body.columns = 2
F.addTab(F.makeTab(emptyDoc(), meta))
await w(800)
const v = app.view
v.focus()
v.dispatch(v.state.tr.insertText('שלום עולם '.repeat(30), 1))
await w(300)
const sys = app.meta.systems.find(s => s.key === 'Mod-1')
runCommand('note:' + sys.id)
await w(500)
o.inNote = !!app.activeInner
app.activeInner?.innerView?.dispatch(app.activeInner.innerView.state.tr.insertText('ביאור'))
await w(300)
// חזרה לגוף בלחיצה
v.focus()
await w(200)
o.backInBody = !app.activeInner
const dlgs = () => [...document.querySelectorAll('.dlg')]
const toasts = () => [...document.querySelectorAll('.toast')].map(t => t.textContent).join('|')
const before = dlgs().length
columnsDialog()
await w(300)
o.opened = dlgs().length === before + 1
o.noToast = !/לחזור תחילה לגוף/.test(toasts())
dlgs().at(-1)?.querySelector('.btn:last-child')?.click()
await w(200)
return o
