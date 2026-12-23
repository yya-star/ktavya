const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { openNoteViews } = await import('ky/src/editor/notes.js')
const N = schema.nodes,
  note = (s, t) => N.note.create({ id: newId('n'), sys: s }, schema.text(t))
const doc = N.doc.create(null, [
  N.paragraph.create({ id: newId() }, [
    schema.text('טקסט ראשון'),
    note('s4', 'הערת שוליים ראשונה'),
    schema.text(' ועוד'),
    note('s1', 'ביאור'),
    schema.text(' שני'),
    note('s4', 'הערה שנייה'),
    note('s5', 'הערת סיום')
  ])
])
addTab(makeTab(doc, newDocMeta('בדיקה')))
app.ui.setView('write')
await w(700)
const rows = [...document.querySelectorAll('.paper-foot .pf-row')].map(r => r.textContent)
document.querySelector('.paper-foot .pf-row').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
await w(400)
const open = openNoteViews().map(v => v.node.textContent)
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { blob, report } = exportDOCX(doc, app.meta, {})
const r = await readDocx(await blob.arrayBuffer())
const back = []
r.doc.descendants(n => {
  if (n.type.name === 'note') back.push(n.attrs.sys + ':' + n.textContent)
})
const b = new Uint8Array(await blob.arrayBuffer())
let s = ''
for (const x of b) s += String.fromCharCode(x)
return { rows, open, report, back, counts: r.counts, b64: btoa(s) }
