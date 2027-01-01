const { driveStore, diskApi } = await import('ky/src/io/disk.js')
const { store } = await import('ky/src/io/storage.js')
const { prepareRestore } = await import('ky/src/io/restoreJournal.js')
const { selectedVersion } = await import('ky/src/io/versionHistory.js')
const json = 'אבג'.repeat(4096)
const id = 'a' + Date.now()
const vid = await store.addVersion(id, 'test', json)
const [meta] = await store.versionIndex(id)
const indexed = meta?.bytes === 24576 && !('json' in meta) && (await selectedVersion(store, meta, id)).json === json
await store.deleteVersion(vid)
const original = window.fetch
const db = new Map()
let gets = 0,
  interrupt = true
try {
  window.fetch = async (path, opts) => {
    const { keys, key, value, prefix, items } = JSON.parse(opts.body)
    let out = {}
    if (path.endsWith('/get')) {
      gets += keys.filter(k => k.startsWith('v/')).length
      out = Object.fromEntries(keys.map(k => [k, db.get(k)]))
    } else if (path.endsWith('/load')) out = Object.fromEntries([...db].filter(([k]) => k.startsWith(prefix)))
    else if (path.endsWith('/del')) keys.forEach(k => db.delete(k))
    else if (path.endsWith('/put')) {
      if (interrupt && key?.startsWith('vi/') && [...db.keys()].filter(k => k.startsWith('d/')).length === 2) {
        interrupt = false
        throw Error('stop')
      }
      for (const [k, v] of Object.entries(items || { [key]: value })) db.set(k, v)
    } else throw Error(path)
    return new Response(JSON.stringify(out))
  }
  const entries = j => j.ids.map(docId => ({ draft: { docId, json }, versions: [{ json, label: 'test' }] }))
  const first = await prepareRestore(diskApi, new TextEncoder().encode('sample'), 3)
  let interrupted = false
  try {
    await first.run(driveStore, entries(first))
  } catch (e) {
    interrupted = e.message.includes('1 מתוך 3')
  }
  const id = first.ids[1]
  await driveStore.putDraft({ docId: id, json: 'changed' })
  const retry = await prepareRestore(diskApi, new TextEncoder().encode('sample'), 3)
  const opened = await retry.run(driveStore, entries(retry))
  const count = p => [...db.keys()].filter(k => k.startsWith(p)).length
  const complete =
    retry.resuming &&
    opened.length === 1 &&
    count('restore/') === 0 &&
    count('d/') === 3 &&
    count('vi/') === 3 &&
    count('v/') === 3
  const preserved = (await driveStore.getDraft(id)).json === 'changed'
  const key = [...db.keys()].find(k => k.startsWith('vi/' + id + '/'))
  db.set(key, '1')
  gets = 0
  await driveStore.versionIndex(id)
  const [rec] = await driveStore.versionIndex(id)
  const lazy =
    gets === 1 && rec.bytes === 24576 && !('json' in rec) && (await selectedVersion(driveStore, rec, id)).json === json
  let mismatch = false
  try {
    await selectedVersion(driveStore, rec, 'other')
  } catch {
    mismatch = true
  }
  return { indexed, interrupted, complete, preserved, lazy, mismatch }
} finally {
  window.fetch = original
}
