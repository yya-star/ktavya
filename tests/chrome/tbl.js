const { layoutDocument } = await import('ky/src/layout/layout.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const e = example(window.KIND || 'writing')
const N = schema.nodes
const cell = (t, h) =>
  N[h ? 'table_header' : 'table_cell'].create(null, N.paragraph.create({ id: newId() }, schema.text(t)))
const rows = [N.table_row.create(null, [cell('עמודה א', 1), cell('עמודה ב', 1)])]
for (let i = 1; i <= 70; i++) rows.push(N.table_row.create(null, [cell('שורה ' + i), cell('תוכן התא בשורה ' + i)]))
const doc = N.doc.create(null, [
  N.paragraph.create({ id: newId() }, schema.text('לפני הטבלה')),
  N.table.create(null, rows),
  N.paragraph.create({ id: newId() }, schema.text('אחרי הטבלה'))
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
  return { pages: r.pages.length, rowsPerPage: r.pages.map(p => p.querySelectorAll('tr').length), issues: r.issues }
} catch (err) {
  return 'ERR ' + err.message
}
