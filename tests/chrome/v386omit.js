const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { notePlan } = await import('ky/src/io/export/notePlan.js')
const { exportDOCX } = await import('ky/src/io/export.js')
let m = newDocMeta('probe')
const cm = S.marks.comment.create({ id: 'c1' })
m.settings.comments = [
  { id: 'c1', author: 'REVIEW_AUTHOR_884', text: 'PRIVATE_REMARK_884', date: '2026-12-28T00:00:00Z', done: false }
]
const n = (sys, content) => S.nodes.note.create({ id: 'n' + sys, sys }, content)
const doc = S.nodes.doc.create(null, [
  S.nodes.paragraph.create(null, [
    S.text('ordinary', [S.marks.comment.create({ id: 'c2' })]),
    n('s1', [S.text('PARENT_884', [cm]), n('s2', S.text('INNER_884'))])
  ])
])

m.settings.comments.push({ id: 'c2', text: 'PUBLIC_884', author: 'editor' })
const { zipParts } = await import('ky/src/io/docx.js')
let count = 0
const errors = []
for (const template of [false, true])
  for (const s1 of ['omit', 'inline', 'end', 'footnote', 'endnote'])
    for (const s2 of ['omit', 'inline', 'end', 'footnote', 'endnote']) {
      const modes = { s1, s2 }
      const file = exportDOCX(doc, m, { modes, template })
      const read = zipParts(await file.blob.arrayBuffer())
      const xml = (
        await Promise.all(read.names().map(async path => new TextDecoder().decode(await read(path, true))))
      ).join('')
      const visible = s1 !== 'omit'
      if (
        !xml.includes('ordinary') ||
        !xml.includes('PUBLIC_884') ||
        xml.includes('PARENT_884') !== visible ||
        xml.includes('INNER_884') !== (visible && s2 !== 'omit') ||
        (!visible && (/PRIVATE_REMARK_884|REVIEW_AUTHOR_884/.test(xml) || notePlan(doc, modes).skipped !== 2))
      )
        errors.push({ template, s1, s2 })
      count++
    }
return { count, errors, original: doc.textContent.includes('INNER_884') && m.settings.comments.length === 2 }
