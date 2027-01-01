// כותרת 1 בחיבור חדש בלי מסגרת; מספור עברי (ט״ו, ט״ז, צירופים); מספר העמוד ורווח הטורים בחיבור חדש; אחרי מעבר מפריסת הדפסה לעימוד תורני ההדפסה היא של הספר המעומד ולא של דפי הכתיבה
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { writingPrintSelected } = await import('ky/src/ui/pages/printmode.js')
const { sampleDoc } = await import('ky/src/doc/sample.js')
const o = {}
o.heading1Deco = newDocMeta('א').styles.heading[1].deco
o.printMode = newDocMeta('א').settings.printMode
const s = sampleDoc()
const meta = PL.applyNewDocLayout(s.meta || newDocMeta('דוגמה'))
meta.settings.printMode = 'current'
meta.settings.printLayout = true
app.ui.setView('write')
F.addTab(F.makeTab(s.doc || s, meta))
await w(1200)
o.printLayoutWriting = { on: PL.printLayoutOn(), writing: writingPrintSelected() }
PL.setPrintLayout(false)
await w(800)
o.afterTorani = { printMode: app.meta.settings.printMode, writing: writingPrintSelected() }
const U = await import('ky/src/util.js')
const nums = [15, 16, 115, 270, 272, 298, 304, 344, 670, 698, 704, 744, 5744]
o.plain = nums.map(n => U.gematriaG(n))
// רשימה שנוצרת בהקלדה – רק מספר כמו שהחיבור כותב אותו
const { autoListKind } = await import('ky/src/editor/autolist.js')
const typed = () => ['א.', 'טו)', 'יה.', 'על.', 'רעב.', 'ערב.'].map(x => autoListKind(x)?.order || 0)
o.typed = [typed()]
app.meta.settings.numReorder = true
o.reordered = nums.map(n => U.gematriaG(n))
o.typed.push(typed())
app.meta.settings.numReorder = false
const fresh = newDocMeta('ב')
o.newDoc = { footerEdge: fresh.layout.page.footerEdge, colGap: fresh.layout.body.colGap }
const M2 = await import('ky/src/doc/model.js')
M2.switchTemplate(fresh, 'regular')
o.afterSwitch = { footerEdge: fresh.layout.page.footerEdge, colGap: fresh.layout.body.colGap }
// עימוד תורני בתבנית "רגיל" עם שני טורים: גם בדפי הכתיבה שני טורים (כמו בחלונית העימוד)
const cm = newDocMeta('טורים')
M2.switchTemplate(cm, 'regular')
cm.layout.body.columns = 2
cm.settings.printLayout = false
F.addTab(F.makeTab((s.doc || s).type.schema.nodes.doc.create(null, (s.doc || s).content), cm))
app.ui.setView('write')
app.ui.writeLayout?.('pages')
await w(1500)
o.toraniCols = getComputedStyle(app.view.dom).columnCount
o.errors = app.errors.length
return o
