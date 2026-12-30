// שם שהמשתמש נתן לסוג הערות נשאר מעל המדור: במעבר בין תבניות, בתבנית אישית, ביוצר התבניות ואחרי פתיחה מחדש
const { app } = await import('ky/src/ctx.js')
const model = await import('ky/src/doc/model.js')
const mine = await import('ky/src/doc/mylayout.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { makeDraft } = await import('ky/src/ui/dialogs/layoutmaker/draft.js')
const o = {}
const titles = L => L.sections.filter(s => s.systems?.some(id => id === 's1' || id === 's2')).map(s => s.title)
const named = () => {
  const m = model.newDocMeta('א')
  model.renameSystem(m, 's1', 'באר מים')
  model.renameSystem(m, 's2', 'עיון הדף')
  return m
}
o.switch = ['mb', 'gemara', 'mb', 'sa', 'nehardea', 'friedman', 'regular', 'mb'].map(t => {
  const m = (o.m ||= named())
  model.switchTemplate(m, t)
  return titles(m.layout)
})
delete o.m
// תבנית אישית שנשמרה מחיבור אחר, עם השמות הרגילים
{
  const other = model.newDocMeta('ב')
  model.switchTemplate(other, 'mb')
  const rec = mine.checkRecord(JSON.parse(JSON.stringify(mine.layoutToRecord(other, 'שלי')))),
    m = named()
  mine.applyMyLayout(m, rec)
  o.mine = titles(m.layout)
}
// יוצר התבניות: מתחילים מתבנית קבועה, שומרים ומחילים
{
  addTab(makeTab(example('mb-right').doc, named()))
  await new Promise(r => setTimeout(r, 400))
  const d = makeDraft(app.meta, null)
  d.start('mb')
  o.maker = titles(d.meta.layout)
  const rec = mine.checkRecord(JSON.parse(JSON.stringify(mine.layoutToRecord(d.meta, 'ת')))),
    m = named()
  mine.applyMyLayout(m, rec)
  o.saved = titles(m.layout)
  // שם שהוקלד בתבנית עצמה נשאר שלה, ושינוי שם מאוחר יותר קודם לו
  Object.assign(d.meta.layout.sections[0], { title: 'שם התבנית', titleSet: true })
  const typed = mine.checkRecord(JSON.parse(JSON.stringify({ ...mine.layoutToRecord(d.meta, 'ת'), id: 'typed' }))),
    own = named()
  mine.applyMyLayout(own, typed)
  o.typed = [titles(own.layout)]
  model.renameSystem(own, 's1', 'שם חדש')
  o.typed.push(titles(own.layout))
}
// חיבור שהשם כבר חזר בו: מתוקן בפתיחה, ושם רגיל בלי שינוי של המשתמש נשאר
{
  const { templateNames } = await import('ky/src/doc/notetypes.js')
  const m = named()
  model.switchTemplate(m, 'gemara')
  model.switchTemplate(m, 'mb')
  for (const L of [m.layout, m.layouts.gemara]) Object.assign(L.sections[0], { title: 'משנה ברורה' })
  templateNames(m)
  o.repaired = [titles(m.layout), titles(m.layouts.gemara)[0]]
  const plain = model.newDocMeta('ג')
  model.switchTemplate(plain, 'mb')
  templateNames(plain)
  o.plain = titles(plain.layout)
}
// פריעדמאן: שוליים קרובים זה לזה; חיבור מגרסה קודמת מתעדכן כשבוחרים שוב את התבנית, ושוליים ששונו ביד נשארים
{
  const m = model.newDocMeta('ה'),
    P = () => [m.layout.page.inner, m.layout.page.outer]
  model.switchTemplate(m, 'friedman')
  o.margins = [P()]
  Object.assign(m.layout.page, { inner: 19.3, outer: 44.5 })
  model.switchTemplate(m, 'friedman')
  o.margins.push(P())
  Object.assign(m.layout.page, { inner: 30, outer: 35 })
  model.switchTemplate(m, 'gemara')
  model.switchTemplate(m, 'friedman')
  o.margins.push(P())
}
// השדה שבהגדרות החיבור משנה את שם סוג ההערות
{
  const { noteSections } = await import('ky/src/ui/dialogs/settings/noteSections.js')
  const box = document.createElement('div'),
    m = model.newDocMeta('ד')
  model.switchTemplate(m, 'mb')
  noteSections(box, () => {}, { meta: m, changed() {}, organized: true })
  const f = box.querySelector('.sc-head input')
  f.value = 'שערי עיון'
  f.dispatchEvent(new Event('change'))
  model.switchTemplate(m, 'gemara')
  o.field = [m.systems[0].name, titles(m.layout)[0]]
}
return o
