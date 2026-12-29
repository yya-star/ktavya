const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta, FORMAT_VERSION } = await import('ky/src/doc/model.js')
const N = S.nodes

const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { metaFromDocx } = await import('ky/src/io/fileops.js')
const m = newDocMeta('בדיקת סימניות')
m.settings.bookmarks = [{ name: 'first', target: 'a' }]
m.settings.comments = ['two', 'one'].map(id => ({ id, author: 'אדם', date: '', text: 'בדיקה', done: id === 'two' }))
const href = 'https://example.org/test'
const p = N.paragraph.create({ id: 'a', lead: 1 }, [S.text('מילה ראשונה ושנייה', [S.marks.link.create({ href })])])
const marked = id => S.text(id, [S.marks.comment.create({ id })])
const q = N.paragraph.create({ id: 'b', lastCenter: true }, [marked('one'), S.text(' '), marked('two')])
const doc = N.doc.create(null, [p, q])
const buf = await exportDOCX(doc, m).blob.arrayBuffer()
const read = zipParts(buf)
const xml = await read('word/document.xml')
const rel = await read('word/_rels/document.xml.rels')
const ids = [...xml.getElementsByTagNameNS('*', 'bookmarkStart')].map(n => n.getAttribute('w:id'))
const link = xml.getElementsByTagNameNS('*', 'hyperlink')[0]
const r = await readDocx(buf),
  meta = metaFromDocx('import', r, false)
const matches = []
r.doc.descendants(n => {
  if (n.isText) for (const mark of n.marks) if (mark.type.name === 'comment') matches.push([n.text, mark.attrs.id])
})
return {
  target:
    [...rel.children].some(n => n.getAttribute('Target') === href) &&
    link?.textContent === p.textContent &&
    link.getElementsByTagNameNS('*', 'r').length === 2,
  unique: ids.length >= 2 && new Set(ids).size === ids.length,
  style: !r.doc.firstChild.attrs.lastCenter && !!r.doc.lastChild.attrs.lastCenter,
  matches,
  states: meta.settings.comments.map(x => [x.id, x.done]).sort()
}
