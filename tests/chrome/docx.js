const { exportDOCX } = await import('ky/src/io/export.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const e = example('writing')
const N = schema.nodes
const c = document.createElement('canvas')
c.width = 40
c.height = 20
c.getContext('2d').fillRect(0, 0, 20, 20)
const png = c.toDataURL('image/png')
const cell = (t, h) =>
  N[h ? 'table_header' : 'table_cell'].create(null, N.paragraph.create({ id: newId() }, schema.text(t)))
const tbl = N.table.create(null, [
  N.table_row.create(null, [cell('א', 1), cell('ב', 1)]),
  N.table_row.create(null, [cell('1'), cell('2')])
])
const note = (sys, txt) => N.note.create({ id: newId('n'), sys }, schema.text(txt))
const doc = N.doc.create(null, [
  N.heading.create({ id: newId(), level: 1 }, schema.text('כותרת')),
  N.paragraph.create({ id: newId() }, [
    schema.text('טקסט'),
    note('s4', 'הערת שוליים'),
    schema.text(' עוד'),
    note('s1', 'ביאור')
  ]),
  N.image.create({ id: newId(), src: png, width: 50, caption: 'כיתוב' }),
  tbl
])
const { blob, report } = exportDOCX(doc, e.meta, { mapFonts: true })
const b = new Uint8Array(await blob.arrayBuffer())
let s = ''
for (const x of b) s += String.fromCharCode(x)
return { b64: btoa(s), report }
