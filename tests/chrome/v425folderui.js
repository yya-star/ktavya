// עותק נוסף בתיקייה: השורה בהגדרות, ההודעות, התזכורת האחת, הסימן בשורת המצב, והשחזור. המפעיל מדומה, והוא עצמו נבדק ב־backup_test.go
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { disk, ls } = await import('ky/src/io/disk.js')
const { serializeTab, store } = await import('ky/src/io/storage.js')
const C = await import('ky/src/io/foldercopy.js')
const U = await import('ky/src/ui/folderbackup.js')
const { lockText, makeLock } = await import('ky/src/io/filelock.js')
const { restore } = await import('ky/src/io/archive.js')
const { example } = await import('ky/src/doc/examples.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (ok, ms = 8000) => {
  for (const end = performance.now() + ms; performance.now() < end; await wait(20)) if (await ok()) return true
  return false
}
const DAY = 24 * 3600000,
  OLD = 'ספר ישן – 0123abcd/'
const server = { state: 'off', last: 0, files: [], shown: 0, chosen: [] },
  kv = new Map()
const answers = {
  '/api/backup/state': () => ({ state: server.state, dir: server.state === 'off' ? '' : 'E:\\', last: server.last }),
  '/api/backup/off': () => ((server.state = 'off'), { ok: true }),
  '/api/backup/write': q => {
    if (server.state !== 'ok') return 409
    server.files.push({
      file: q.title + ' – 89abcdef/' + server.files.length + q.ext,
      doc: q.doc,
      mtime: Date.now(),
      size: 2048,
      b64: q.b64
    })
    server.last = Date.now()
    return { file: '' }
  },
  '/api/backup/list': q => ({ files: server.files.filter(f => (q.view ? f.file.startsWith(OLD) : f.doc === q.doc)) }),
  '/api/backup/read': q => ({ name: q.file.split('/')[1], b64: server.files.find(f => f.file === q.file).b64 }),
  '/api/backup/drop': () => ({ dropped: [] }),
  '/api/kv/put': q => {
    for (const [k, v] of Object.entries({ ...q.items, ...(q.key ? { [q.key]: q.value } : {}) })) kv.set(k, v)
    return { ok: true }
  },
  '/api/kv/get': q => Object.fromEntries((q.keys || [q.key]).filter(k => kv.has(k)).map(k => [k, kv.get(k)])),
  '/api/kv/keys': () => ({ keys: [...kv.keys()] })
}
const realFetch = window.fetch
window.fetch = async (path, init) => {
  if (!String(path).startsWith('/api/')) return realFetch(path, init)
  const r = (answers[path] || (() => ({ ok: true })))(JSON.parse(init?.body || '{}'))
  return typeof r === 'number' ? new Response('missing', { status: r }) : new Response(JSON.stringify(r))
}
const row = () => {
  const box = U.folderRow()[1]
  document.body.append(box)
  return box
}
const lines = box => [...box.children].map(n => n.textContent.replace(/\d\d:\d\d/, 'HH:MM'))
const press = (root, label) => {
  const button = [...(root?.querySelectorAll('button') || [])].find(b => b.textContent.trim() === label)
  if (!button) throw new Error('no button: ' + label + ' in ' + root?.textContent.slice(0, 200))
  button.click()
}
const alerts = () =>
  [...document.querySelectorAll('.alert-bar .ab-row')].map(r => r.querySelector('.ab-msg').textContent)
const dismiss = () =>
  [...document.querySelectorAll('.alert-bar .ab-row')]
    .find(r => /עות/.test(r.textContent))
    .querySelector('.ab-x')
    .click()
const ours = () => alerts().filter(t => /עות/.test(t))
const out = {}

// בדפדפן השורה נעולה, עם הסבר
out.browser = [lines(row()), row().querySelector('button').disabled]
disk.on = true
window.roshemFolder = {
  choose: async view => {
    server.chosen.push(!!view)
    if (!view) server.state = 'ok'
    return true
  },
  show: async () => server.shown++
}
const stop = await C.startFolderCopies()
U.startFolderNotices()
try {
  const e = example('writing')
  F.addTab(F.makeTab(e.doc, e.meta))
  const box = row()
  out.off = lines(box)
  press(box, 'בחירת תיקייה…')
  await until(() => server.files.some(f => f.doc === app.tab.docId))
  await wait(200)
  out.on = lines(box)
  press(box, 'פתיחת התיקייה')
  out.shown = server.shown

  // הכונן נותק: הודעה אחת ביום, והיא יורדת כשהעותק נכתב
  const type = text => app.view.dispatch(app.view.state.tr.insertText(text, app.view.state.doc.content.size - 1))
  const change = async text => {
    type(text)
    C.copyToFolder(app.tab)
    await wait(300)
  }
  server.state = 'missing'
  await change('ענן')
  out.missing = [ours(), lines(box)]
  dismiss()
  await change('קשת')
  out.onceADay = ours().length
  // שבוע בלי עותק: סימן בשורת המצב
  const sign = document.querySelector('.st-copies')
  out.sign = [sign.hidden]
  server.last = Date.now() - 8 * DAY
  await C.checkFolder()
  out.sign.push(sign.hidden)
  server.state = 'ok'
  await C.retryCopies()
  await wait(100)
  out.sign.push(sign.hidden, ours().length)

  // העותקים של החיבור בחלון הגרסאות, ופתיחה כחיבור חדש
  const { versionsDialog } = await import('ky/src/ui/dialogs/versions.js')
  store.versionIndex = async () => []
  await versionsDialog()
  const win = () => [...document.querySelectorAll('.dlg')].at(-1)
  await until(() => win()?.textContent.includes('עותקים בתיקייה'))
  const was = app.tab,
    before = was.state
  out.versions = win().querySelectorAll('.tbl:last-of-type tr').length > 0
  const tabs = app.tabs.length
  press(win(), 'פתיחה כחיבור חדש')
  await until(() => app.tabs.length > tabs)
  await wait(200)
  out.opened = [
    app.tabs.length - tabs,
    app.tab.docId !== was.docId,
    was.state === before,
    /ענןקשת/.test(app.view.state.doc.textContent),
    !document.querySelector('.dlg')
  ]

  // מחשב חדש: שחזור מתיקייה, בלי לשנות את ההגדרה. חיבור מוגן שואל סיסמה ונשאר מוגן
  const b64 = text => btoa(String.fromCharCode(...new TextEncoder().encode(text)))
  const json = JSON.stringify(serializeTab(was))
  server.files.push(
    { file: OLD + 'א.ktav', mtime: Date.now() - DAY, size: 5000, b64: 'eA==' },
    { file: OLD + 'ב.ktav', mtime: Date.now(), size: 5000, b64: b64(await lockText(json, await makeLock('אבג'))) }
  )
  restore()
  await until(() => win()?.textContent.includes('מאיפה לשחזר'))
  press(win(), 'מתיקייה של עותקים')
  await until(() => win()?.textContent.includes('העותק האחרון של כל חיבור'))
  out.restore = [...win().querySelectorAll('td:first-child')].map(n => n.textContent)
  const count = app.tabs.length
  press(win(), 'פתיחה כחיבור חדש')
  await until(() => win()?.querySelector('input[type=password]'))
  win().querySelector('input[type=password]').value = 'אבג'
  press(win(), 'פתיחה')
  await until(() => app.tabs.length > count)
  await wait(200)
  out.locked = [app.tab.locked, !!app.tab.lock, server.chosen.at(-1), server.state]
  press(win(), 'סגירה')

  // כיבוי, אחרי אישור
  press(box, 'כיבוי')
  await wait(100)
  press(win(), 'כיבוי')
  await until(() => C.folderCopy.state === 'off')
  out.stopped = lines(box).length

  // תזכורת אחת אחרי חודש, למי שלא הדליק
  const remind = since => {
    ls.setItem('ky-folder-since', since)
    U.startFolderNotices()
    const n = alerts().filter(t => /עותק נוסף, מעצמו/.test(t)).length
    return [n, ls.getItem('ky-folder-since') === 'done']
  }
  out.reminder = [remind(String(Date.now() - 20 * DAY)), remind(String(Date.now() - 31 * DAY))]
  dismiss()
  out.reminder.push(remind('done'))
} finally {
  stop()
  for (const tab of app.tabs) tab.dirty = false
}
return out
