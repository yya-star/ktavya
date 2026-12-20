// תבניות עימוד מתוסף: manifest.layouts עם ההרשאה layout; מופיעות עם "התבניות שלי", לקריאה בלבד
const { app } = await import('ky/src/ctx.js')
const { services } = await import('ky/src/ctx/services.js')
const P = await import('ky/src/plugins/store.js')
const M = await import('ky/src/doc/mylayout.js')
const S = await import('ky/src/io/layoutstore.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const rec = M.layoutToRecord(app.meta, 'עימוד מהתוסף')
const files = (perm, layout) => ({
  'plugin.json': JSON.stringify({
    id: 'tpl-pack',
    name: 'חבילת תבניות',
    version: '1.0',
    api: 2,
    permissions: perm,
    layouts: ['layouts/a.ktlayout']
  }),
  'index.html': '<p>x</p>',
  'layouts/a.ktlayout': layout
})
const text = JSON.stringify({ format: 'ktav-layout', version: 1, templates: [rec] })
const err = f => {
  try {
    P.packageOf(f)
    return 'ok'
  } catch (e) {
    return e.message
  }
}
o.noPerm = err(files([], text))
o.badFile = err(files(['layout'], '{"x":1}'))
P.installPlugin(P.packageOf(files(['layout'], text)), ['layout'])
await wait(100)
const mine = S.myLayouts().filter(r => r.plugin)
o.listed = mine.map(r => [r.name, r.plugin])
services.ui.setTemplate('u:' + mine[0].id)
o.applied = M.templateName(app.meta)
// הכרטיס: בלי מחיקה
const { myLayoutCards } = await import('ky/src/ui/dialogs/mylayouts.js')
const card = [
  ...myLayoutCards(
    app.meta,
    () => {},
    () => {}
  ).querySelectorAll('.tplcard')
].find(c => c.textContent.includes('עימוד מהתוסף'))
o.cardButtons = [...card.querySelectorAll('button')].map(b => b.textContent)
o.cardNote = card.querySelector('.tp-d').textContent
// כיבוי התוסף – התבנית יורדת מהרשימה
P.setPluginEnabled('tpl-pack', false)
await wait(100)
o.afterDisable = S.myLayouts().filter(r => r.plugin).length
P.removePlugin('tpl-pack')
return o
