const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta, FORMAT_VERSION } = await import('ky/src/doc/model.js')
const N = S.nodes

const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { zipParts, readDocx } = await import('ky/src/io/docx.js')
const colors = ['#fff2a8', '#c8f0c0', '#c4eef5', '#f5c8ef', '#c9d8ff', '#ffc9c9', '#efe0a0', '#e6e6e6', '#cfcfcf']
const doc = N.doc.create(
  null,
  N.paragraph.create(
    { id: 'a' },
    colors.map(color => S.text('אב', [S.marks.highlight.create({ color })]))
  )
)
const out = []
for (const mirror of [true, false]) {
  const meta = newDocMeta('שוליים')
  Object.assign(meta.layout.page, { inner: 28, outer: 14, mirror })
  const buf = await exportDOCX(doc, meta).blob.arrayBuffer()
  const xml = await zipParts(buf)('word/document.xml')
  const names = [...xml.getElementsByTagNameNS('*', 'highlight')].map(n => n.getAttribute('w:val'))
  const { page } = await readDocx(buf)
  out.push({ mirror: page.mirror, inner: Math.round(page.inner), outer: Math.round(page.outer), names })
}
return out
