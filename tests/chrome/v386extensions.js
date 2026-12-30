const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta, FORMAT_VERSION } = await import('ky/src/doc/model.js')
const N = S.nodes

const { parseFile, serializeTab } = await import('ky/src/io/storage.js')
const { makeTab } = await import('ky/src/io/fileops.js')
const { openText } = await import('ky/src/io/fileops/open.js')
const { restoreDraftTab } = await import('ky/src/io/fileops/restore.js')
const original = serializeTab(
  makeTab(N.doc.create(null, N.paragraph.create({ id: 'p' }, S.text('טקסט'))), newDocMeta('בדיקה'))
)
const parse = o => parseFile(JSON.stringify(o))
const ordinary = !parse(original).copyOnly
const root = parse({ ...original, extra: 1 }).copyOnly
const meta = parse({ ...original, meta: { ...original.meta, extra: 1 } }).copyOnly
original.doc.content[0].attrs.unknownField = 1
const json = JSON.stringify(original)
const parsed = parseFile(json)
await openText(json, 'file.ktav', { name: 'file.ktav' })
const copy = t => t.docId !== original.docId && !t.handle && t.dirty && !t.fileName
const draft = restoreDraftTab(original.docId, { docId: original.docId, json, fileName: 'file.ktav', dirtyFile: false })
return {
  ordinary,
  root,
  meta,
  attrs: parsed.copyOnly && parsed.warnings.length > 0,
  copy: copy(app.tab),
  draft: copy(draft)
}
