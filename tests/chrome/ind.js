const { layoutDocument } = await import('ky/src/layout/layout.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const e = example('writing')
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const w = n => Array.from({ length: n }, (_, i) => voc[i % voc.length]).join(' ')
const parts = [16, 22, 40].map(n =>
  schema.nodes.paragraph.create({ id: newId(), indent2: true, lastCenter: true, lead: 2 }, schema.text(w(n)))
)
const doc = schema.nodes.doc.create(null, parts)
let m = document.createElement('div')
m.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(m)
let o = document.createElement('div')
o.id = 'T-out'
o.style.cssText = 'position:absolute;left:0;top:0;z-index:99999;background:#888'
document.body.append(o)
const r = await layoutDocument(doc, e.meta, m, o)
return [...o.querySelectorAll('.flow-piece p')].map(p => [
  p.style.getPropertyValue('--ky-indent'),
  Math.round(p.getBoundingClientRect().height),
  getComputedStyle(p).textAlignLast
])
