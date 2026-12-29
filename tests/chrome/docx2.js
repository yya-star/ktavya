const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const e = example('writing'),
  N = schema.nodes,
  M = schema.marks
const c = document.createElement('canvas')
c.width = 40
c.height = 20
c.getContext('2d').fillRect(0, 0, 20, 20)
const png = c.toDataURL('image/png')
const note = (sys, txt) => N.note.create({ id: newId('n'), sys }, schema.text(txt))
const doc = N.doc.create(null, [
  N.heading.create({ id: newId(), level: 1 }, schema.text('כותרת')),
  N.paragraph.create({ id: newId() }, [
    schema.text('טקסט '),
    schema.text('אדום', [M.color.create({ color: '#c00000' })]),
    schema.text(' מודגש', [M.highlight.create({ color: '#fff2a8' })]),
    schema.text(' גדול', [M.size.create({ pt: 18 })]),
    note('s4', 'הערת שוליים')
  ]),
  N.image.create({ id: newId(), src: png, width: 50 }),
  N.page_break.create({ id: newId() }),
  N.paragraph.create({ id: newId(), dir: 'ltr' }, [schema.text('English paragraph here')]),
  N.paragraph.create({ id: newId() }, [schema.text('אחרי מעבר עמוד')])
])
const { blob } = exportDOCX(doc, e.meta, { mapFonts: true })
const r = await readDocx(await blob.arrayBuffer())
const out = []
r.doc.forEach(n =>
  out.push([
    n.type.name,
    n.attrs.dir || '',
    n.textContent.slice(0, 30),
    n.type.name === 'image' ? n.attrs.width + ':' + n.attrs.src.slice(0, 22) : '',
    (() => {
      const ms = new Set()
      n.descendants(t => {
        if (t.isText) t.marks.forEach(m => ms.add(m.type.name + (m.attrs.color || m.attrs.pt || m.attrs.family || '')))
        return true
      })
      return [...ms].join(',')
    })()
  ])
)
return { out, counts: r.counts, warnings: r.warnings, title: r.title }
