// משנה ברורה בלי ציון – רק הדיבור המתחיל (צורת המפרשים › ללא ציון כלל)
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const kind = window.KIND || 'mb-right'
const e = example(kind)
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים בשעת העריכה'.split(' ')
const w = (n, t) =>
  Array.from({ length: n }, (_, i) => voc[i % voc.length] + (i % 9 === 8 ? '־' + t + i : '')).join(' ')
const note = (sys, txt) => schema.nodes.note.create({ id: newId('n'), sys }, schema.text(txt))
const parts = [
  schema.nodes.heading.create({ id: newId(), level: 2, deco: 'lines', numbered: false }, schema.text('סימן א'))
]
const N = window.NPARA || 8
for (let i = 1; i <= N; i++) {
  parts.push(
    schema.nodes.paragraph.create({ id: newId() }, [
      schema.text('סעיף ' + i + ' ' + w(40, 'ג' + i)),
      note('s1', 'דיבור ' + i + '. ' + w(i % 3 === 0 ? 160 : 45, 'א' + i)),
      schema.text(' ' + w(15, 'ד' + i) + ' '),
      note('s2', 'הרחבה ' + i + '. ' + w(i % 2 ? 25 : 70, 'ב' + i)),
      schema.text(' סוף סעיף ' + i + '.')
    ])
  )
}
const doc = schema.nodes.doc.create(null, parts)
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
const t0 = performance.now()
const { setMarkMode } = await import('ky/src/ui/notes/notesform.js')
for (const sec of e.meta.layout.sections.filter(x => ['x1', 'x2'].includes(x.id))) setMarkMode(sec, e.meta, 'none')
const r = await layoutDocument(doc, e.meta, m, o)
// analysis
const out = []
r.pages.forEach((pg, i) => {
  const body = [...pg.querySelectorAll('.flow-piece')].filter(
    x => !x.querySelector('.flow-note') || x.closest('.flow-body')
  )
  const bodyB = [...pg.querySelectorAll('.flow-piece:not(:has(.flow-note))')].map(x => x.getBoundingClientRect())
  const noteB = [...pg.querySelectorAll('.flow-piece:has(.flow-note)')]
    .filter(x => !x.closest('.flow-margin'))
    .map(x => x.getBoundingClientRect())
  const maxBody = Math.max(-1e9, ...bodyB.map(b => b.bottom)),
    minNote = Math.min(1e9, ...noteB.map(b => b.top))
  const pr = pg.getBoundingClientRect()
  out.push({
    page: i + 1,
    body: bodyB.length,
    notes: noteB.length,
    bodyAboveNotes: maxBody <= minNote + 0.5,
    bodyBottom: Math.round(maxBody - pr.top),
    notesTop: Math.round(minNote - pr.top),
    notesBottom: Math.round(Math.max(...noteB.map(b => b.bottom)) - pr.top),
    pageH: Math.round(pr.height)
  })
})
const marks = [...o.querySelectorAll('.nmark')].map(x => x.textContent).join('')
const labels = [...o.querySelectorAll('.flow-note .sl')].length
const leads = [...o.querySelectorAll('.flow-note .lead')].slice(0, 4).map(x => x.textContent)
return {
  ms: Math.round(performance.now() - t0),
  pages: r.pages.length,
  bad: out.filter(x => !x.bodyAboveNotes).length,
  marks,
  labels,
  leads,
  out
}
