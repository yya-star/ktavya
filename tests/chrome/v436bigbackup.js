// גיבוי נייד גדול בתוכנה המותקנת (io/archive.js, bigwrite.go): נכתב בחלקים, ומגיע שלם. תקלה באמצע מבטלת ונאמרת. המפעיל מדומה
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { DiskHandle } = await import('ky/src/io/disk.js')
const { backup } = await import('ky/src/io/archive.js')
const { readLibrary } = await import('ky/src/io/libraryfile.js')
const { store, parseFile } = await import('ky/src/io/storage.js')
const { example } = await import('ky/src/doc/examples.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (ok, ms = 8000) => {
  for (const end = performance.now() + ms; performance.now() < end; await wait(20)) if (await ok()) return true
  return false
}
const server = { calls: [], parts: [], size: 0, file: null, failAt: -1 }
const big = q => {
  server.calls.push(q.do)
  if (q.do === 'begin') {
    server.parts = []
    server.size = 0
    return { id: 'w1' }
  }
  if (q.id !== 'w1') return 409
  if (q.do === 'part') {
    if (server.parts.length === server.failAt) return 507
    const bytes = Uint8Array.from(atob(q.b64), c => c.charCodeAt(0))
    if (q.at !== server.size) return 409
    server.parts.push(bytes)
    server.size += bytes.length
  }
  if (q.do === 'end') {
    if (q.at !== server.size) return 409
    server.file = new Blob(server.parts)
  }
  return { ok: true }
}
const realFetch = window.fetch,
  realPicker = window.showSaveFilePicker,
  realSlice = Blob.prototype.slice
window.fetch = async (path, init) => {
  if (path !== '/api/file/big') return realFetch(path, init)
  const r = big(JSON.parse(init.body))
  return typeof r === 'number' ? new Response('x', { status: r }) : new Response(JSON.stringify(r))
}
const toasts = part => [...document.querySelectorAll('.toast')].some(t => t.textContent.includes(part))
const out = {}
try {
  // החלקים נשלחים לפי הסדר, בגודל קבוע, גם כשהכתיבה בחתיכות קטנות ובאמצע אות
  const text = 'אבגדה'.repeat(7)
  const stream = await new DiskHandle('D:\\א.kybackup').createStream(16)
  for (const c of text) await stream.write(new Blob([c]))
  await stream.close()
  out.parts = [server.parts.map(p => p.length), (await server.file.text()) === text]

  // הגיבוי עצמו, כשהוא גדול מכדי לרדת מהדפדפן
  const e = example('writing')
  F.addTab(F.makeTab(e.doc, e.meta))
  app.view.dispatch(app.view.state.tr.insertText('ענן', app.view.state.doc.content.size - 1))
  store.draftIds = async () => []
  Blob.prototype.slice = function (...a) {
    if (a[0] === -1) return { arrayBuffer: () => Promise.reject(new Error('too big')) }
    return realSlice.apply(this, a)
  }
  const kinds = []
  window.showSaveFilePicker = async o => {
    kinds.push(Object.values(o.types[0].accept)[0][0])
    return new DiskHandle('D:\\גיבוי.kybackup')
  }
  const run = async () => {
    server.calls = []
    const done = backup()
    const button = () => [...document.querySelectorAll('.dlg button')].find(b => b.textContent === 'בחירת מקום')
    await until(button)
    button().click()
    await done
  }
  await run()
  const library = await readLibrary(server.file)
  out.saved = [
    [...kinds],
    server.calls[0],
    server.calls.at(-1),
    library.books.length === app.tabs.length,
    library.books.some(b => /ענן/.test(parseFile(b.json).doc.textContent)),
    toasts('נשמר: גיבוי.kybackup')
  ]

  // אין מקום באמצע: הכתיבה מבוטלת, והקובץ הקודם נשאר
  const before = server.file
  server.failAt = 0
  await run()
  out.full = [server.calls, server.file === before, toasts('יצירת הגיבוי נכשלה: אין מקום בכונן.')]
} finally {
  Blob.prototype.slice = realSlice
  window.fetch = realFetch
  window.showSaveFilePicker = realPicker
  for (const tab of app.tabs) tab.dirty = false
}
return out
