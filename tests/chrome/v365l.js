// תבניות עימוד אישיות: שמירה, החלה לפי תפקיד המערכת, חזרה, ייצוא וייבוא, חיבור חדש
const { app } = await import('ky/src/ctx.js')
const { services } = await import('ky/src/ctx/services.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const M = await import('ky/src/doc/mylayout.js')
const S = await import('ky/src/io/layoutstore.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const confirmBtn = () => [...document.querySelectorAll('.dlg button')].find(b => b.textContent === 'אישור').click()
const o = {}
const ex = example('mb-right')
addTab(makeTab(ex.doc, ex.meta))
await wait(800)
const meta = app.meta
const mainSec = m => m.layout.sections.find(s => s.systems.includes(m.systems.find(x => x.role === 'main').id))
// שינוי בעימוד ושמירה כתבנית – דרך החלון
mainSec(meta).columns = 3
mainSec(meta).lastCenter = true
meta.layout.body.sideWidth = 0.31
services.ui.saveLayoutTemplate()
await wait(200)
const inp = document.querySelector('.dlg input')
inp.value = 'הספר שלי'
confirmBtn()
await wait(300)
const rec = S.myLayouts().find(r => r.name === 'הספר שלי')
o.saved = {
  base: rec.base,
  roles: rec.layout.sections.map(s => s.roles.map(r => r.role + r.n).join('+')).join(' '),
  inUse: meta.layout.mine?.name
}
o.key = M.layoutKey(meta.layout).startsWith('u:')
// חיבור אחר, עם שמות מערכות אחרים – המדורים לפי תפקיד
const other = newDocMeta('אחר')
for (const s of other.systems) s.name = 'שם אחר ' + s.id
M.applyMyLayout(other, rec)
const ms = mainSec(other)
o.other = {
  cols: ms.columns,
  last: ms.lastCenter,
  side: other.layout.body.sideWidth,
  tpl: other.layout.template,
  name: M.templateName(other)
}
o.allAssigned = other.systems
  .filter(s => !s.nestedOnly)
  .every(s => other.layout.sections.some(x => x.systems.includes(s.id)))
// מעבר לתבנית קבועה וחזרה: השינוי בחיבור נשמר
services.ui.setTemplate('sa')
o.sa = { tpl: meta.layout.template, mine: !!meta.layout.mine }
mainSec(meta)
services.ui.setTemplate('u:' + rec.id)
o.back = { cols: mainSec(meta).columns, name: M.templateName(meta) }
// בחירה ברצועה
const opts = [...document.querySelectorAll('optgroup.my-layouts option')].map(x => x.textContent)
o.ribbonOption = opts.includes('הספר שלי')
// ייבוא: אותו שם במזהה אחר – מקבל מספר; קובץ פגום – הודעה
const copy = { ...rec, id: 'other1' }
const added = S.importLayoutsText(JSON.stringify({ format: 'ktav-layout', version: 1, templates: [copy] }))
o.imported = added.map(r => r.name)
try {
  S.importLayoutsText('{"kind":"ktav-layout","v":1,"id":"x","name":"x","base":"zzz","layout":{}}')
} catch (e) {
  o.bad = e.message
}
// חיבור חדש מתבנית עימוד
services.file.newDoc({ myLayout: rec.id })
await wait(200)
confirmBtn()
await wait(500)
o.newDoc = { name: M.templateName(app.meta), cols: mainSec(app.meta).columns }
S.deleteMyLayout(rec.id)
S.deleteMyLayout('other1')
o.left = S.myLayouts().length
return o
