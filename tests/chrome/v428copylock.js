// סיסמה לחיבור שכבר יש לו עותקים בתיקייה: ההודעה, ומחיקה רק אחרי בחירה ואחרי שעותק מוגן נכתב. המפעיל מדומה
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { disk } = await import('ky/src/io/disk.js')
const { store } = await import('ky/src/io/storage.js')
const C = await import('ky/src/io/foldercopy.js')
const U = await import('ky/src/ui/folderbackup.js')
const { passwordDialog } = await import('ky/src/io/fileops/filepassword.js')
const { example } = await import('ky/src/doc/examples.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (ok, ms = 8000) => {
  for (const end = performance.now() + ms; performance.now() < end; await wait(20)) if (await ok()) return true
  return false
}
const server = { state: 'ok', files: [], drops: [], writeError: 0, stuck: '' }
let n = 0
const secret = text => text.includes('ktav-yad-locked')
const answers = {
  '/api/backup/state': () => ({ state: server.state, dir: 'E:\\', last: 0 }),
  '/api/backup/write': q => {
    if (server.state !== 'ok') return 409
    if (server.writeError) return server.writeError
    const text = new TextDecoder().decode(Uint8Array.from(atob(q.b64), c => c.charCodeAt(0)))
    server.files.push({ file: 'f/' + n++, doc: q.doc, mtime: Date.now(), size: 1, locked: secret(text) })
    return { file: '' }
  },
  '/api/backup/list': q => (server.state === 'ok' ? { files: server.files.filter(f => f.doc === q.doc) } : 409),
  '/api/backup/drop': q => {
    const dropped = q.files.filter(f => f !== server.stuck)
    // מה היה בתיקייה ברגע המחיקה: כבר יש עותק מוגן
    server.drops.push(server.files.some(f => f.doc === q.doc && f.locked))
    server.files = server.files.filter(f => !dropped.includes(f.file))
    return { dropped }
  }
}
const realFetch = window.fetch
window.fetch = async (path, init) => {
  if (!String(path).startsWith('/api/')) return realFetch(path, init)
  const r = (answers[path] || (() => ({ ok: true })))(JSON.parse(init?.body || '{}'))
  return typeof r === 'number' ? new Response('missing', { status: r }) : new Response(JSON.stringify(r))
}
const win = () => [...document.querySelectorAll('.dlg')].at(-1)
const press = label => {
  const button = [...(win()?.querySelectorAll('button') || [])].find(b => b.textContent.trim() === label)
  if (!button) throw new Error('no button: ' + label + ' in ' + win()?.textContent.slice(0, 200))
  button.click()
}
const asked = () => win()?.getAttribute('aria-label') === 'עותקים בלי סיסמה'
const toasts = part => [...document.querySelectorAll('.toast')].some(t => t.textContent.includes(part))
const copies = tab => {
  const mine = server.files.filter(f => f.doc === tab.docId)
  return [mine.filter(f => !f.locked).length, mine.filter(f => f.locked).length]
}
const type = text => app.view.dispatch(app.view.state.tr.insertText(text, app.view.state.doc.content.size - 1))
const copy = async text => {
  const before = server.files.length
  type(text)
  C.copyToFolder(app.tab)
  await until(() => server.files.length > before)
  await wait(50)
}
const open = () => {
  const e = example('writing')
  F.addTab(F.makeTab(e.doc, e.meta))
  return app.tab
}
const protect = async () => {
  passwordDialog()
  for (const input of win().querySelectorAll('input[type=password]')) input.value = 'אבגד'
  press(app.tab.locked ? 'החלפת הסיסמה' : 'הגנה')
  await until(() => app.tab.lock && win()?.getAttribute('aria-label') !== 'הגנה בסיסמה')
}
const out = {}
disk.on = true
window.roshemFolder = { choose: async () => true, show: async () => {} }
store.versionIndex = async () => []
const stop = await C.startFolderCopies()
U.startFolderNotices()
try {
  // חיבור בלי עותקים: אין הודעה
  const fresh = open()
  await protect()
  await wait(300)
  out.fresh = [asked(), copies(fresh)]

  // שני עותקים גלויים: ההודעה מוצגת, המיקוד על ההשארה, ובלי בחירה דבר לא נמחק
  const tab = open()
  await copy('ענן')
  await copy('קשת')
  await protect()
  out.asked = [await until(asked), /יש 2 עותקים/.test(win().textContent), copies(tab)]
  await wait(100)
  out.focus = document.activeElement.textContent
  press('השארת העותקים')
  await wait(300)
  out.kept = [copies(tab), server.drops.length]

  // אחר כך, בהיסטוריית החיבור. העותק המוגן לא נכתב: דבר לא נמחק
  const { versionsDialog } = await import('ky/src/ui/dialogs/versions.js')
  const later = async () => {
    await versionsDialog()
    await until(() => win()?.textContent.includes('מחיקת עותקים בלי סיסמה…'))
    press('מחיקת עותקים בלי סיסמה…')
    await until(asked)
    press('מחיקת העותקים')
  }
  server.writeError = 507
  await later()
  out.full = [await until(() => toasts('העותקים לא נמחקו')), copies(tab), server.drops.length]
  server.writeError = 0
  await C.retryCopies()
  await later()
  out.dropped = [
    await until(() => toasts('נכתב עותק עם הסיסמה')),
    copies(tab)[0],
    copies(tab)[1] > 0,
    [...server.drops]
  ]

  // החלפת סיסמה כשכל העותקים מוגנים: אין הודעה
  await protect()
  await wait(300)
  out.again = asked()

  // עותק שאי אפשר למחוק: נאמר שנשאר. חיבור אחר לא נפגע
  const other = open()
  await copy('נחל')
  const third = open()
  await copy('הר')
  await copy('גבעה')
  server.stuck = server.files.at(-1).file
  await protect()
  await until(asked)
  press('מחיקת העותקים')
  out.left = [await until(() => toasts('חלק מהעותקים')), copies(third)[0], copies(other)]

  // עותק שלא ירד מהענן ואין עליו רישום: מוצג לחוד ולא נמחק. כשאין אחרים – רק הודעה
  server.stuck = ''
  const cloud = open()
  await copy('עמק')
  server.files.push({ file: 'f/cloud', doc: cloud.docId, mtime: Date.now(), size: 1, unknown: true })
  await protect()
  await until(asked)
  out.cloud = [/עותק אחד של החיבור/.test(win().textContent), /עוד לא ירד מהענן/.test(win().textContent)]
  press('מחיקת העותקים')
  await until(() => copies(cloud)[0] === 1)
  out.cloud.push(server.files.some(f => f.file === 'f/cloud'))
  await protect()
  out.cloud.push(await until(() => toasts('עוד לא ירד מהענן')), asked())

  // התיקייה לא מחוברת
  const away = open()
  await copy('סלע')
  server.state = 'missing'
  await protect()
  out.away = [await until(() => toasts('התיקייה של העותקים לא מחוברת')), asked(), copies(away)]
} finally {
  stop()
  for (const tab of app.tabs) tab.dirty = false
}
return out
