// הכותרת הרצה בפריסת הדפסה לעולם לא עולה על הטקסט. (כמו Word) היא במרחק קבוע מקצה הדף ולא זזה עם השוליים (גם אחרי שינוי שוליים, וגם במעבר בין חיבורים עם אותה כותרת)
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const errs = []
const oe = console.error
console.error = (...a) => {
  errs.push(a.join(' '))
  oe(...a)
}
app.prefs.newDocLayout = 'print'
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const doc = () =>
  S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: newId() }, S.text('והנה בגמרא מבואר שהדין כך הוא'))])
const o = {}
const head = () => [...document.querySelectorAll('.pw-head')].find(x => x.offsetParent)
const gap = () => {
  const h = head(),
    t = app.view.dom.querySelector('p')
  return h && t ? Math.round(t.getBoundingClientRect().top - h.getBoundingClientRect().bottom) : null
}
F.addTab(F.makeTab(doc(), PL.applyNewDocLayout(newDocMeta('חיבור'))))
app.ui.writeLayout?.('pages')
await w(1500)
o.head = !!head()
o.gap20 = gap() > 0
const y0 = head()?.getBoundingClientRect().top
app.meta.layout.page.top = 40
app.metaChanged()
await w(1200)
o.fixedEdge = Math.abs(head()?.getBoundingClientRect().top - y0) < 2
o.gap40 = gap() > 0
app.meta.layout.page.top = 10
app.metaChanged()
await w(1200)
o.gap10 = gap() >= 0
// חיבור שני עם אותה כותרת ושוליים רגילים, אחרי חיבור עם שוליים גדולים
app.meta.layout.page.top = 40
app.metaChanged()
await w(1000)
F.addTab(F.makeTab(doc(), PL.applyNewDocLayout(newDocMeta('חיבור'))))
await w(1500)
o.secondDoc = gap() > 0
o.errs = errs.length ? errs.slice(0, 3).join(' | ') : 0
return o
