// חלונית העימוד: העמודים ממלאים את רוחב החלונית גם אחרי שינוי גודלה; עמודים זה לצד זה – מימין לשמאל
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const meta = newDocMeta('עימוד')
meta.layout.template = 'regular'
const paras = Array.from({ length: 40 }, (_, i) =>
  S.nodes.paragraph.create(null, S.text('שורה ' + i + ' '.repeat(1) + 'טקסט '.repeat(40)))
)
F.addTab(F.makeTab(S.nodes.doc.create(null, paras), meta))
await w(400)
app.ui.setView('split')
await w(2500)
const pane = document.querySelector('.pages-pane')
const sheet = () => document.querySelector('.pages-wrap > .sheet-shell')
// כמה מרוחב החלונית העמוד ממלא (בלי הריפוד ופס הגלילה)
const fill = () => Math.round((sheet().getBoundingClientRect().width / (pane.clientWidth - 50)) * 100)
const o = { pageFit: app.prefs.pageFit, fillStart: fill() }
pane.style.flex = '0 0 300px'
await w(400)
o.fillNarrow = fill()
pane.style.flex = '0 0 600px'
await w(400)
o.fillWide = fill()
// הגדלה ידנית מבטלת את המעקב
app.pv.setZoom(app.pv.state.zoom + 0.1)
const z = app.pv.state.zoom
pane.style.flex = '0 0 450px'
await w(400)
o.manualKept = app.pv.state.zoom === z && !app.prefs.pageFit
// זה לצד זה
app.prefs.spread = true
document.querySelector('.pages-wrap').classList.add('spread')
app.pv.fitWidth()
await w(300)
const [a, b] = document.querySelectorAll('.pages-wrap > .sheet-shell')
o.spreadRtl = a.getBoundingClientRect().left > b.getBoundingClientRect().left
o.spreadSameRow = Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) < 2
app.prefs.spread = false
document.querySelector('.pages-wrap').classList.remove('spread')
pane.style.flex = ''
return o
