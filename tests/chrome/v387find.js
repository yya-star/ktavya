// הגדרות שקשה למצוא: נפתחות מחיפוש הפעולות, ובמנוע הקודם יש הסבר ומעבר למנוע החדש
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const { itemOff } = await import('ky/src/ui/dialogs/settings/layoutitems.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const top = () => [...document.querySelectorAll('.dlg')].at(-1)
const engine = app.prefs.layoutEngine
app.prefs.layoutEngine = 'book'
runCommand('text_height')
await wait(200)
const change = () => [...top().querySelectorAll('button')].find(b => b.textContent === 'מעבר למנוע החדש')
o.shown = top().textContent.includes('הטקסט לגובה העמוד')
o.offer = !!change()
o.off = itemOff('vAlign', app.meta.layout)
change().click()
await wait(200)
o.after = [app.prefs.layoutEngine, !!change(), itemOff('vAlign', app.meta.layout)]
top().querySelector('.dlg-x').click()
await wait(200)
runCommand('heading_drop')
await wait(200)
o.drop = [top().querySelector('.dlg-h, h2, h3')?.textContent || '', top().textContent.includes('רווח מראש העמוד')]
top().querySelector('.dlg-x').click()
app.prefs.layoutEngine = engine
return o
