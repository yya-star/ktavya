// טורים בפריסת הדפסה: כותרות סעיף ופסקאות בהזחת שורה שנייה. כל קטע טורים בסוף עמוד (גם כשפסקה נחתכת בגבול העמוד)
// נגמר באותו גובה, והאיזון לא מזיז את גבולות העמודים
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { colBottoms } = await import('ky/src/ui/pages/pagewrite/colbal.js')
const meta = newDocMeta('טורים')
app.prefs.newDocLayout = 'print'
PL.applyNewDocLayout(meta)
meta.layout.body.columns = 2
const N = schema.nodes
const words = 'דבר חשוב אוסר במינו בכל שהוא והם שבעה דברים ואלו הם אגוזי פרך ורמוני בדן וחביות סתומות'.split(' ')
const text = (k, len) => Array.from({ length: len }, (_, i) => words[(i * 7 + k) % words.length]).join(' ')
const parts = []
;[60, 230, 90, 260, 75, 210, 180, 95, 240, 120, 150, 80].forEach((len, i) => {
  parts.push(N.heading.create({ id: newId(), level: 3 }, schema.text('סעיף ' + 'אבגדהוזחטיכל'[i])))
  parts.push(N.paragraph.create({ id: newId(), indent2: true }, schema.text(text(i, len))))
})
F.addTab(F.makeTab(N.doc.create(null, parts), meta))
await w(1000)
if (!app.pageWrite?.active) {
  const built = app.once('pagewrite')
  app.ui.setView('write')
  app.ui.writeLayout('pages')
  await built
}
await w(2000)
const pw = app.pageWrite
const breaks = () => pw.pages.map(p => (p.brk ? p.brk.kind + ':' + p.brk.pos : 'end')).join(' ')
// כל קטע חוץ מהאחרון (בסוף החיבור מספר שורות אי־זוגי בפסקה אחת משאיר טור אחד ארוך בשורה – כמו ב־Word)
const spread = () =>
  Math.max(
    ...colBottoms(app.view.dom, 2)
      .slice(0, -1)
      .map(b => (b.length > 1 ? Math.max(...b) - Math.min(...b) : 0))
  )
// האיזון המדויק – אחרי "יישור טורים" (בזמן הכתיבה בלי איזון)
await (await import('ky/src/ui/pages/colalign.js')).alignColumns()
await w(500)
const on = { breaks: breaks(), spread: spread() }
app.meta.settings.colExact = false
pw.invalidate()
pw.paginate(true)
await w(2000)
const off = breaks()
delete app.meta.settings.colExact
return {
  pages: pw.pages.length > 1,
  cutInParagraph: on.breaks.includes('inline'),
  balanced: on.spread < 1,
  sameBreaks: on.breaks === off
}
