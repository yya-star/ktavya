// עימוד הספר, קטעים ארוכים: פסקה עם רווח ברוחב אפס בין המילים, ושרשרת "שמור עם הבאה" ארוכה מעמוד – והקודם ב"למפתחים"
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const N = schema.nodes
const body = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const m = document.createElement('div')
m.style.cssText = 'position:absolute;left:-30000px;top:0'
const out = document.createElement('div')
out.style.cssText = 'position:absolute;left:-60000px;top:0'
document.body.append(m, out)
const lay = async kids => {
  out.replaceChildren()
  const r = await layoutDocument(N.doc.create(null, kids), newDocMeta('ב'), m, out)
  return { pages: r.pages.length, clipped: (r.issues || []).some(i => i.kind === 'clip') }
}
const zw = () => [N.paragraph.create({ id: 'a' }, schema.text(body.repeat(120).replace(/ /g, '\u200b')))]
const chain = () =>
  Array.from({ length: 60 }, (_, i) => N.paragraph.create({ id: 'k' + i, keepNext: true }, schema.text(body.repeat(2))))
const o = {}
o.now = { zw: await lay(zw()), chain: await lay(chain()) }
userPrefs.prefs.longParts = 'off'
o.before = { zw: await lay(zw()), chain: await lay(chain()) }
delete userPrefs.prefs.longParts
m.remove()
out.remove()
return o
