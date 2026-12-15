const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
let m = document.getElementById('T-m')
if (!m) {
  m = document.createElement('div')
  m.id = 'T-m'
  m.style.cssText = 'position:absolute;left:-30000px;top:0'
  document.body.append(m)
}
let o = document.getElementById('T-out')
if (!o) {
  o = document.createElement('div')
  o.id = 'T-out'
  o.style.cssText = 'position:absolute;left:0;top:0;z-index:99999;background:#888'
  document.body.append(o)
}
const tpl = window.TPL || 'gemara',
  N = window.NPARA || 6
const voc = [
  'המחבר',
  'כותב',
  'במחברת',
  'קטע',
  'לדוגמה',
  'ובשוליים',
  'מצרף',
  'הערה',
  'קצרה',
  'המבהירה',
  'את',
  'סדר',
  'הדברים',
  'בשעת',
  'העריכה'
]
const w = (c, id) =>
  Array.from({ length: c }, (_, i) => voc[(i * 7 + id.length) % voc.length] + (i % 13 === 12 ? '־' + id : '')).join(' ')
const meta = newDocMeta('בדיקה')
meta.layout = templateLayout(tpl === 'columns' ? 'regular' : tpl, meta.systems)
if (tpl === 'columns') meta.layout.body.columns = 2
const note = (sys, t) => schema.nodes.note.create({ id: newId('n'), sys }, schema.text(t))
const parts = [schema.nodes.heading.create({ id: newId(), level: 2 }, schema.text('פרק ראשון'))]
for (let i = 1; i <= N; i++) {
  const len = window.SHORT ? [15, 25, 10, 30, 20, 12][i % 6] : [60, 140, 40, 90, 200, 70][i % 6]
  parts.push(
    schema.nodes.paragraph.create({ id: newId() }, [
      schema.text('סעיף ' + i + ' ' + w(len, 'ג' + i)),
      note('s1', w(40 + ((i * 37) % 120), 'א' + i)),
      schema.text(' והמשך ' + w(20, 'ד' + i)),
      note('s2', w(30 + ((i * 53) % 110), 'ב' + i)),
      note('s3', 'ציון ' + i + ' ' + w(8, 'צ' + i)),
      note('s4', 'הערה ' + i + ' ' + w(15 + ((i * 11) % 30), 'ה' + i))
    ])
  )
}
const doc = schema.nodes.doc.create(null, parts)
const T0 = performance.now()
const r = await layoutDocument(doc, meta, m, o)
let bad = 0
r.pages.forEach(pg => {
  const bb = [...pg.querySelectorAll('.flow-bodybox .flow-piece')].map(x => x.getBoundingClientRect().bottom)
  const nn = [...pg.querySelectorAll('.flow-notesbox .flow-piece')].map(x => x.getBoundingClientRect().top)
  if (bb.length && nn.length && Math.max(...bb) > Math.min(...nn) + 0.5) bad++
})
// מספר הביאורים התחתונים שצוירו
const firstPage = new Map()
r.pages.forEach((pg, i) =>
  pg.querySelectorAll('.flow-notesbox .flow-piece').forEach(x => {
    if (!firstPage.has(x.dataset.flowId)) firstPage.set(x.dataset.flowId, i)
  })
)
return {
  tpl,
  ms: Math.round(performance.now() - T0),
  pages: r.pages.length,
  bad,
  bottomNotes: firstPage.size,
  issues: r.issues
}
