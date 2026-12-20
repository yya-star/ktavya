// הסרגל: חיבור חדש בלי שוליים מראה; תיבת "מראה" בסוף הסרגל מפעילה ומכבה אותם
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const w = ms => new Promise(r => setTimeout(r, ms))
app.prefs.newDocLayout = 'print'
const meta = PL.applyNewDocLayout(M.newDocMeta('מראה'))
app.prefs.newDocLayout = 'torani'
const long = 'טקסט ארוך לבדיקת העמודים. '.repeat(400)
F.addTab(F.makeTab(S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: 'p1' }, S.text(long))]), meta))
app.prefs.ruler = true
app.ui.writeLayout('pages')
await w(2500)
const o = {}
const box = document.querySelector('.ruler-mirror input')
o.newDocOff = app.meta.layout.page.mirror === false
o.box = !!box && !document.querySelector('.ruler-mirror').hidden
o.unchecked = box?.checked === false
o.paperOff = !app.pageWrite.paper.classList.contains('pw-mirror')
box.click()
await w(1500)
o.on = app.meta.layout.page.mirror === true && app.pageWrite.paper.classList.contains('pw-mirror')
box.click()
await w(1500)
o.offAgain = app.meta.layout.page.mirror === false && !app.pageWrite.paper.classList.contains('pw-mirror')
return o
