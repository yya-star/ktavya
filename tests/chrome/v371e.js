// הערכת העמודים בטורים – מדויקת: כל עמוד נבדק בבלוק טורים משלו; אף עמוד לא חורג, אין תיקון אחרי הציור (capCut),
// ובעמוד שנחתך באמצע פסקה נשאר פחות משורה. "הקודם" ב"למפתחים" מחזיר את ההערכה עם מרווח הביטחון
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { services } = await import('ky/src/ctx/services.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const p = t => S.nodes.paragraph.create({ id: newId() }, S.text(t)),
  h = t => S.nodes.heading.create({ id: newId(), level: 1 }, S.text(t))
const open = async mode => {
  app.prefs.colEstimate = mode
  const meta = PL.applyNewDocLayout(M.newDocMeta('טורים'))
  meta.layout.body.columns = 2
  meta.settings.printLayout = true
  meta.styles.heading[1] = { ...meta.styles.heading[1], cols: 1 }
  const kids = [h('א')]
  for (let i = 0; i < 60; i++)
    kids.push(p(long.repeat(2 + (i % 5)) + 'סוף.'), ...(i % 13 === 12 ? [h('פרק ' + i)] : []))
  F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
  app.ui.writeLayout('flow')
  await w(300)
  app.ui.writeLayout('pages')
  await w(5000)
}
// לכל עמוד: כמה הוא חורג מגובה הדף, והמקום הפנוי בתחתית (pw-fill)
const pagesInfo = () => {
  const pw = services.pageWrite,
    g = pw.geom(),
    ratio = pw.ratio()
  let top = pw.paper.getBoundingClientRect().top
  return pw.pages.map(pg => {
    const e = pw.pageEls.get(pg.uid)
    const over = (e.foot.getBoundingClientRect().bottom - top) / ratio - g.H
    top = e.gap.getBoundingClientRect().bottom
    return { over, fill: pg.fill || 0, inline: pg.brk?.kind === 'inline' }
  })
}
const o = {}
await open('exact')
const pw = services.pageWrite
const lh = pw.bodyLh(app.view.dom) / pw.ratio()
const ex = pagesInfo()
o.pages = ex.length >= 6
o.noOverflow = ex.every(x => x.over <= 0.5)
o.noCapCut = pw.capCut.size === 0
o.fullPages = ex.filter(x => x.inline).every(x => x.fill < lh)
await open('safe')
const sf = pagesInfo()
o.safeNoOverflow = sf.every(x => x.over <= 0.5)
// בהערכה הזהירה נשאר בעמודים יותר מקום פנוי (בלי העמוד האחרון – בו מה שנשאר מהחיבור)
const free = list => list.slice(0, -1).reduce((a, x) => a + x.fill, 0)
o.exactFuller = free(ex) < free(sf)
app.prefs.colEstimate = 'exact'
app.ui.setView('write')
return o
