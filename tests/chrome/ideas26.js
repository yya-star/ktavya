// איתור כותרת, חיפוש פקודות בתיאור, טווח הדפסה, מידות עמוד מותאמות, בירור פרטי בבדיקת חיבור
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema } = await import('ky/src/doc/schema.js')
const { pageSizes } = await import('ky/src/doc/model.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const out = {}
const v = app.view
const H = (t, l) =>
  schema.nodes.heading.create({ id: 'h' + Math.random().toString(36).slice(2, 7), level: l }, schema.text(t))
const P = t => schema.nodes.paragraph.create({ id: 'p' + Math.random().toString(36).slice(2, 7) }, schema.text(t))
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, [H('הִלְכוֹת שַׁבָּת', 2), P('א'), H('הלכות פסח', 2), P('ב')]))
app.prefs.outline = true
app.prefs.outlineTab = 'struct'
app.savePrefs()
app.ui.applyLayout()
await w(600)
const s = document.querySelector('.ol-search')
out.search = !!s
if (s) {
  s.value = 'שבת'
  s.dispatchEvent(new Event('input'))
  await w(50)
  out.found = [...document.querySelectorAll('.outline .ol-item')].map(x => x.textContent)
}
// מחרוזות הפקודות והנתיבים של הסידור הקודם. הבדיקה החדשה ב־ux-navigation.
app.prefs.uxNavigation = false
runCommand('palette')
await w(150)
const pi = document.querySelector('.palette input')
pi.value = 'Ctrl+S'
pi.dispatchEvent(new Event('input'))
await w(50)
out.palKey = document.querySelector('.pl-item.hl')?.textContent
pi.value = 'דיבור המתחיל המודגש'
pi.dispatchEvent(new Event('input'))
await w(50)
out.palDesc = [...document.querySelectorAll('.pl-item')].slice(0, 2).map(x => x.textContent)
pi.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
await w(50)
out.sizes = Object.keys(pageSizes({ size: '200×280 מ״מ', w: 200, h: 280 })).at(-1)
return out
