// טיוטות רבות וגדולות: אף תשובה מהשרת לא מכילה יותר מטיוטה אחת, והרשימה, החיפוש, הגיבוי והשחזור עובדים
const { driveStore, disk } = await import('ky/src/io/disk.js')
const { store, serializeTab } = await import('ky/src/io/storage.js')
const { libraryDialog } = await import('ky/src/ui/dialogs/versions.js')
const { backup, restore } = await import('ky/src/io/archive.js')
const { FindBar } = await import('ky/src/ui/shell/find.js')
const { app } = await import('ky/src/ctx.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async f => {
  for (let i = 0; i < 100 && !f(); i++) await wait(50)
  return f()
}
const db = new Map(),
  result = {}
let unreadable = 0
const onUnreadable = () => unreadable++
const before = {
  fetch: window.fetch,
  store: { ...store },
  on: disk.on,
  click: HTMLInputElement.prototype.click,
  arrayBuffer: Blob.prototype.arrayBuffer,
  picker: window.showSaveFilePicker
}
const createURL = URL.createObjectURL
let saved = null,
  picked = null
const kv = async (path, opts) => {
  if (!String(path).startsWith('/api/kv/')) return new Response('{}')
  const { keys, key, value, prefix, items } = JSON.parse(opts.body)
  let out = {}
  if (path.endsWith('/load')) out = Object.fromEntries([...db].filter(([k]) => k.startsWith(prefix)))
  else if (path.endsWith('/keys')) out = [...db.keys()].filter(k => k.startsWith(prefix))
  else if (path.endsWith('/get')) out = Object.fromEntries(keys.filter(k => db.has(k)).map(k => [k, db.get(k)]))
  else if (path.endsWith('/del')) keys.forEach(k => db.delete(k))
  else for (const [k, v] of Object.entries(items || { [key]: value })) db.set(k, v)
  // כמו בדפדפן כשהתשובה ארוכה ממחרוזת אחת
  if (!Array.isArray(out) && Object.keys(out).filter(k => /^(d|v)\//.test(k)).length > 1)
    throw TypeError('Failed to fetch')
  return new Response(JSON.stringify(out))
}
// מה ששוחזר בלבד: הלשוניות הפתוחות נשמרות בינתיים גם הן
const restoredNow = () => {
  const of = p => [...db].filter(([k]) => k.startsWith(p)).map(([, v]) => v)
  return {
    drafts: of('d/').filter(v => /"title":"[^"]*\(שחזור\)"/.test(v)).length,
    versions: of('vi/').filter(v => JSON.parse(v).kind === 'restored').length
  }
}
// שחזור מקובץ, והתשובה לשאלה שלפניו
const restoreFrom = async file => {
  picked = file
  const done = restore()
  const yes = await until(() => [...document.querySelectorAll('.dlg button')].find(b => b.textContent === 'שחזור'))
  yes?.click()
  await done
  return restoredNow()
}
try {
  window.fetch = kv
  window.addEventListener('ky-draft-unreadable', onUnreadable)
  Object.assign(store, driveStore)
  disk.on = true
  const own = JSON.stringify(serializeTab(app.tab, app.view.state))
  for (const i of [1, 2, 3]) {
    const book = JSON.parse(own)
    book.meta.title = 'טיוטה ' + i
    book.doc.content = [{ type: 'paragraph', attrs: {}, content: [{ type: 'text', text: 'מחרוזת' + i }] }]
    const json = JSON.stringify(book)
    await store.putDraft({
      docId: 'd' + i,
      title: book.meta.title,
      json,
      modified: '2026-01-0' + i,
      fileName: null,
      dirtyFile: true
    })
    for (const label of ['א', 'ב']) await store.addVersion('d' + i, label, json)
  }
  db.set('d/broken', '{')

  const summary = await store.allDrafts({ summary: true }).catch(e => e.message)
  result.summary = Array.isArray(summary) && summary.map(d => [d.title, d.json === undefined])
  result.unreadable = unreadable

  await libraryDialog()
  const rows = [...document.querySelectorAll('.file-library tr')]
  result.rows = rows.map(r => r.cells[0].textContent)
  URL.createObjectURL = b => ((saved = b), createURL.call(URL, b))
  ;[...(rows[0]?.querySelectorAll('button') || [])].find(b => b.textContent === 'הורדה')?.click()
  await until(() => saved)
  result.downloaded = !!saved && (await saved.text()).includes('מחרוזת3')
  document.querySelector('.file-library .dlg-x, .dlg-x')?.click()

  const bar = Object.assign(Object.create(FindBar.prototype), {
    multiToken: 0,
    scope: 'all',
    q: { value: 'מחרוזת' },
    o: {},
    count: document.createElement('span'),
    res: document.createElement('div'),
    mark() {}
  })
  await bar.searchMany()
  result.found = bar.multi.filter(g => !g.open).map(g => [g.title, g.hits.length])

  saved = null
  await backup()
  const file = saved && new File([saved], 'a.kybackup'),
    library = file && JSON.parse(await file.text())
  result.backup = library && {
    format: library.format,
    books: library.books.length,
    versions: library.books.reduce((n, b) => n + b.versions.length, 0)
  }
  // הגיבוי נקרא גם שורה אחר שורה, וכך נקרא גיבוי שארוך ממחרוזת אחת
  if (file) {
    const { readLibrary } = await import('ky/src/io/libraryfile.js')
    result.byLines = JSON.stringify(await readLibrary(file, 0)) === JSON.stringify(library)
    const cut = new File([file.slice(0, file.size - 3)], 'cut.kybackup')
    result.cut = await readLibrary(cut, 0).then(
      () => false,
      e => e.message
    )
    HTMLInputElement.prototype.click = function () {
      if (this.type !== 'file') return before.click.call(this)
      const dt = new DataTransfer()
      dt.items.add(picked)
      this.files = dt.files
      this.onchange()
    }
    result.restored = await restoreFrom(file)
    // גיבוי שהדפדפן לא הצליח להחזיק: לא מודיעים שירד, והוא נכתב ישר לקובץ שנבחר
    const dir = await navigator.storage.getDirectory(),
      target = await dir.getFileHandle('big.kybackup', { create: true })
    window.showSaveFilePicker = async () => target
    Blob.prototype.arrayBuffer = async function () {
      if (this.size === 1) throw new DOMException('gone', 'NotReadableError')
      return before.arrayBuffer.call(this)
    }
    saved = null
    const writing = backup()
    const choose = await until(() =>
      [...document.querySelectorAll('.dlg button')].find(b => b.textContent === 'בחירת מקום')
    )
    choose?.click()
    await writing
    Blob.prototype.arrayBuffer = before.arrayBuffer
    const big = JSON.parse(await (await target.getFile()).text())
    result.big = { downloaded: !!saved, books: big.books.length, versions: big.books.flatMap(b => b.versions).length }
    await dir.removeEntry('big.kybackup')
    // קובץ מגרסה קודמת: הכול בשורה אחת
    const old = JSON.stringify({ format: 'ktav-library', version: 1, date: 'x', books: library.books.slice(0, 1) })
    result.old = await restoreFrom(new File([old], 'old.kybackup'))
    result.oldByLines = (await readLibrary(new File([old], 'old.kybackup'), 0)).books.length
  }
} finally {
  window.fetch = before.fetch
  Object.assign(store, before.store)
  disk.on = before.on
  HTMLInputElement.prototype.click = before.click
  URL.createObjectURL = createURL
  Blob.prototype.arrayBuffer = before.arrayBuffer
  window.showSaveFilePicker = before.picker
  window.removeEventListener('ky-draft-unreadable', onUnreadable)
}
return result
