const { layoutDocument } = await import('ky/src/layout/layout.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const e = example('writing')
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const w = n => Array.from({ length: n }, (_, i) => voc[i % voc.length]).join(' ')
const note = (sys, txt) => schema.nodes.note.create({ id: newId('n'), sys }, schema.text(txt))
const H = (t, tpl) => schema.nodes.heading.create({ id: newId(), level: 1, tpl }, schema.text(t))
const P = () =>
  schema.nodes.paragraph.create({ id: newId() }, [
    schema.text(w(60)),
    note('s1', w(40)),
    schema.text(' ' + w(20)),
    note('s2', w(30)),
    schema.text(' סוף.')
  ])
const doc = schema.nodes.doc.create(null, [
  H('פרק רגיל'),
  P(),
  P(),
  H('פרק משנה ברורה', 'mb'),
  P(),
  P(),
  P(),
  H('חזרה', 'doc'),
  P()
])
let m = document.createElement('div')
m.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(m)
let o = document.createElement('div')
o.id = 'T-out'
o.style.cssText = 'position:absolute;left:0;top:0;z-index:99999;background:#888'
document.body.append(o)
try {
  const r = await layoutDocument(doc, e.meta, m, o)
  return {
    pages: r.pages.length,
    titles: r.pages.map(p => [
      p.dataset.page,
      p.querySelector('h1')?.textContent || '',
      p.querySelectorAll('.flow-titles').length,
      p.querySelector('.pnum')?.textContent
    ])
  }
} catch (err) {
  return 'ERR ' + err.message + err.stack
}
