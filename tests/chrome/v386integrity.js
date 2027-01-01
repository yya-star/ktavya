const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta, FORMAT_VERSION } = await import('ky/src/doc/model.js')
const N = S.nodes

const { openText } = await import('ky/src/io/fileops/open.js')
const { store, parseFile, FileError } = await import('ky/src/io/storage.js')
const { driveStore } = await import('ky/src/io/disk.js')
const { MetadataStep } = await import('ky/src/editor/metastep.js')
const doc = N.doc.create(null, N.paragraph.create({ id: 'sample' }, S.text('חיבור לבדיקה')))
const data = {
  format: 'ktav-yad',
  version: FORMAT_VERSION,
  docId: 'original',
  doc: doc.toJSON(),
  meta: { ...newDocMeta('מקור'), word: {} },
  wordPkg: { b64: 'cHJvYmU=' },
  wordFile: 'original.docx'
}
const rejects = patch => {
  try {
    parseFile(JSON.stringify({ ...data, ...patch }))
    return false
  } catch (e) {
    return e instanceof FileError
  }
}
const valid = [0, -1, 'a', 2.2, null].every(version => rejects({ version })) && rejects({ doc: data.doc.content[0] })
const text = JSON.stringify(data)
const file = name => ({ name, isSameEntry: async other => name === other.name })
const open = async name => openText(text, name, file(name))
const hasPkg = () => app.tab.wordPkg?.b64 === data.wordPkg.b64 && app.tab.wordFile === data.wordFile
await open('a.ktav')
await open('a.ktav')
const reload = hasPkg()
await open('b.ktav')
const second = app.tab.docId,
  tabs = app.tabs.length
await open('b.ktav')
const single = app.tab.docId === second && second !== 'original' && app.tabs.length === tabs
const add = store.addVersion
try {
  store.addVersion = async () => {
    throw new Error('unavailable')
  }
  await open('a.ktav')
} finally {
  store.addVersion = add
}
const backup = hasPkg() && !app.tab.handle && app.tab.docId !== 'original'
const get = store.getDraft,
  fetch0 = window.fetch
let corrupt = false,
  retained = false
try {
  const saved = { 'd/unreadable': '{', 'd/good': JSON.stringify({ docId: 'good', json: text }) }
  window.fetch = async path => new Response(JSON.stringify(path.endsWith('/keys') ? Object.keys(saved) : saved))
  try {
    await driveStore.getDraft('unreadable')
  } catch {
    corrupt = true
  }
  retained = (await driveStore.allDrafts()).map(d => d.docId).join() === 'good'
  store.getDraft = driveStore.getDraft
  await openText(JSON.stringify({ ...data, docId: 'unreadable' }), 'x.ktav', file('x.ktav'))
} finally {
  store.getDraft = get
  window.fetch = fetch0
}
const protectedDraft = app.tab.docId !== 'unreadable' && !app.tab.handle
const ref = app.meta
const step = new MetadataStep(JSON.stringify(ref), JSON.stringify({ ...ref, extraField: 1 }))
const apply = s => app.view.dispatch(app.view.state.tr.step(s))
apply(step)
const added = app.meta.extraField === 1
apply(step.invert())
const restored = app.meta === ref && !('extraField' in ref)
apply(step)
return {
  valid,
  reload,
  single,
  backup,
  corrupt,
  retained,
  protectedDraft,
  undo: added && restored && app.meta.extraField === 1
}
