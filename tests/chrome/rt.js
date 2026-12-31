// Word round trip: export a document with lists + headings, then import it back
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const N = schema.nodes,
  P = t => N.paragraph.create({ id: newId() }, schema.text(t))
const li = (...c) => N.list_item.create(null, c)
const doc = N.doc.create(null, [
  N.heading.create({ id: newId(), level: 1 }, schema.text('ראשית')),
  N.heading.create({ id: newId(), level: 3 }, schema.text('סעיף')),
  N.ordered_list.create({ id: newId(), kind: 'heb', order: 1 }, [
    li(P('אחד')),
    li(P('שתיים'), N.bullet_list.create({ id: newId() }, [li(P('תת'))])),
    li(P('שלוש'))
  ]),
  P('באמצע'),
  N.ordered_list.create({ id: newId(), kind: 'heb', order: 1, cont: true }, [li(P('ארבע'))]),
  N.ordered_list.create({ id: newId(), kind: 'decimal', order: 5 }, [li(P('חמש'))])
])
const e = example('writing')
const { blob } = exportDOCX(doc, e.meta, {})
const buf = await blob.arrayBuffer()
const r = await readDocx(buf)
const out = []
r.doc.forEach(n =>
  out.push(
    n.type.name +
      (n.attrs.level ? n.attrs.level : '') +
      (n.attrs.kind ? ':' + n.attrs.kind + ':' + n.attrs.order + (n.attrs.cont ? ':cont' : '') : '') +
      ' ' +
      n.textContent
  )
)
const b = new Uint8Array(buf)
let s = ''
for (const x of b) s += String.fromCharCode(x)
return { out, warnings: r.warnings, counts: r.counts, b64: btoa(s) }
