// פריסת הדפסה: מעבר לתבנית עימוד אחרת (משנה ברורה) לא מבטל את טורי הגוף של החיבור
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { emptyDoc } = await import('ky/src/io/fileops/tabs.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
app.ui.writeLayout('pages')
const meta = newDocMeta()
meta.settings.printLayout = true
Object.assign(meta.layout.body, { columns: 2, colGap: 6, colRule: true })
F.addTab(F.makeTab(emptyDoc(), meta))
await w(500)
app.ui.setTemplate('mb')
await w(500)
const B = () => app.meta.layout.body
o.mb = { tpl: app.meta.layout.template, cols: B().columns, gap: B().colGap, rule: B().colRule }
app.ui.setTemplate('sa')
await w(300)
o.sa = { tpl: app.meta.layout.template, cols: B().columns }
// שינוי מספר הטורים, וחזרה לתבנית קודמת – נשאר מה שנקבע עכשיו
B().columns = 3
app.ui.setTemplate('mb')
await w(300)
o.backToMb = B().columns
// לא בפריסת הדפסה – הטורים נשמרים גם בתבנית שלא מציגה אותם (v384c)
const m2 = newDocMeta()
Object.assign(m2.layout.body, { columns: 3 })
F.addTab(F.makeTab(emptyDoc(), m2))
await w(300)
app.ui.setTemplate('sa')
await w(300)
o.bookTemplateCols = B().columns ?? 1
return o
