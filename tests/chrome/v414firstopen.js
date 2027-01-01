// טורים בפריסת הדפסה: גלישה של פחות מחצי פיקסל, שבאה מעיגול, לא גוררת עימוד חוזר; גלישה אמיתית – כן (render.js colFix)
const { app } = await import('ky/src/ctx.js')
const { services } = await import('ky/src/ctx/services.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const text = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים '
const doc = S.nodes.doc.create(
  null,
  Array.from({ length: 30 }, (_, i) => S.nodes.paragraph.create({ id: 'p' + i }, S.text(text.repeat(6))))
)
const meta = newDocMeta('בדיקה')
meta.layout.body.columns = 2
F.addTab(F.makeTab(doc, meta))
app.ui.setTemplate('__print')
const pw = services.pageWrite
for (let i = 0; i < 40 && !(pw.pages.length > 2 && pw.colInfo); i++) await wait(100)
await wait(500)
const pg = pw.pages[1],
  p = pw.pageEls.get(pg.uid),
  key = pw.capCut.size
// העמוד גבוה ב־0.8 פיקסל מהדף, ומתוכם over לא נכנסים גם אחרי ביטול המילוי
const fixes = over => {
  p.fill.style.height = (pg.fill || 0) + 0.8 + 'px'
  pg.fill = 0.8 - over
  const paginate = pw.paginate
  let again = false
  pw.paginate = () => (again = true)
  pw.colFix(pw.pages, pw.geom(), pw.ratio())
  return wait(50).then(() => {
    pw.paginate = paginate
    return again
  })
}
const filled = pg.fill || 0
const small = await fixes(0.2)
pg.fill = filled
const big = await fixes(0.7)
return { pages: pw.pages.length > 2, caps: key > 0, small, big }
