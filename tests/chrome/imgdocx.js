// תמונות בייצוא וייבוא Word – חיתוך, עטיפה, עיגון, כיתוב; דף שער; ליטוש (keepLines, pageBreakBefore)
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const e = example('writing'),
  N = schema.nodes
const c = document.createElement('canvas')
c.width = 400
c.height = 200
c.getContext('2d').fillRect(0, 0, 200, 200)
const png = c.toDataURL('image/png')
const P = (t, a = {}) => N.paragraph.create({ id: newId(), ...a }, schema.text(t))
const I = a => N.image.create({ id: newId(), src: png, natW: 400, natH: 200, ...a })
const doc = N.doc.create(null, [
  N.title_page.create({ id: newId() }, [P('שם הספר', { align: 'center', size: 30 })]),
  P('פתיחה'),
  I({ width: 50, caption: 'כיתוב רגיל' }),
  I({ width: 30, wrap: 'around', align: 'left', caption: 'צפה' }),
  P('פסקה שעוטפת את התמונה'),
  I({ width: 60, anchor: 'top', cropL: 20, cropB: 10 }),
  P('פסקה שלא מתפצלת', { keepTogether: true }),
  P('פסקה בעמוד חדש', { breakBefore: 'page' })
])
const { blob } = exportDOCX(doc, e.meta, { mapFonts: true })
const r = await readDocx(await blob.arrayBuffer())
const out = []
r.doc.forEach(n =>
  out.push(
    n.type.name === 'image'
      ? [
          'image',
          n.attrs.width,
          n.attrs.align,
          n.attrs.wrap,
          n.attrs.anchor,
          n.attrs.caption,
          [n.attrs.cropL, n.attrs.cropT, n.attrs.cropR, n.attrs.cropB].join('/'),
          n.attrs.natW
        ]
      : [n.type.name, n.textContent.slice(0, 30), n.attrs.keepTogether || '']
  )
)
return { out, counts: r.counts, warnings: r.warnings }
