// עותק נוסף בתיקייה: מתי נכתב, מה נכתב, מה קורה כשהכונן מנותק, וקובץ מוגן שלא נכתב גלוי. המפעיל עצמו נבדק ב־backup_test.go
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { ls } = await import('ky/src/io/disk.js')
const { parseFile, store } = await import('ky/src/io/storage.js')
const C = await import('ky/src/io/foldercopy.js')
const { example } = await import('ky/src/doc/examples.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (ok, ms = 8000) => {
  for (const end = performance.now() + ms; performance.now() < end; await wait(20)) if (await ok()) return true
  return false
}
// תיקייה מדומה: אותן תשובות כמו של המפעיל
const disk = { state: 'ok', files: [], error: 0, delay: 0 }
const api = async (path, q) => {
  const what = path.split('/').pop()
  if (what === 'state') return { state: disk.state, dir: 'D:\\', last: 0, sameDrive: false }
  await wait(disk.delay)
  const status = disk.state === 'ok' ? disk.error : 409
  if (status) throw Object.assign(new Error(what), { status })
  if (what === 'write') {
    const text = new TextDecoder().decode(Uint8Array.from(atob(q.b64), c => c.charCodeAt(0)))
    disk.files.push({ file: 'f/' + disk.files.length, doc: q.doc, ext: q.ext, mtime: Date.now(), text })
    return { file: 'f' }
  }
  if (what === 'list') return { files: disk.files.filter(f => f.doc === q.doc) }
  disk.files = disk.files.filter(f => !(f.doc === q.doc && q.files.includes(f.file)))
  return { dropped: q.files }
}
const of = tab => disk.files.filter(f => f.doc === tab.docId)
const textOf = f => parseFile(f.text).doc.textContent
const type = text => app.view.dispatch(app.view.state.tr.insertText(text, app.view.state.doc.content.size - 1))
const waiting = () => JSON.parse(ls.getItem('ky-folder-waiting') || '[]').length
// כאילו עברו עשר דקות מהגיבוי האחרון
const backup = async tab => {
  tab.lastAutoVersion = 0
  await F.saveDraft(tab)
}
const open = () => {
  const e = example('writing')
  F.addTab(F.makeTab(e.doc, e.meta))
  return app.tab
}
const out = {}
let stop = await C.startFolderCopies(api)
try {
  // חיבור שלא השתנה לא מועתק. אחרי שינוי: עותק אחד, ולא שוב בלי שינוי נוסף
  const a = open()
  await backup(a)
  await wait(200)
  out.untouched = of(a).length
  type('ענן')
  await backup(a)
  out.copied = await until(() => of(a).length === 1)
  out.whole = textOf(of(a)[0]) === app.view.state.doc.textContent
  out.ext = of(a)[0].ext
  await backup(a)
  await wait(200)
  out.again = of(a).length

  // הכונן מנותק: העבודה ממשיכה, והעותק האחרון בלבד נכתב כשהוא חוזר
  disk.state = 'missing'
  type(' קשת')
  await backup(a)
  await until(() => C.folderCopy.state === 'missing')
  type(' נחל')
  await backup(a)
  await wait(200)
  out.away = [C.folderCopy.state, of(a).length, waiting()]
  disk.state = 'ok'
  await C.retryCopies()
  out.back = [C.folderCopy.state, of(a).length, textOf(of(a)[1]).endsWith('קשת נחל'), waiting()]

  // אין מקום, ואז התפנה
  disk.error = 507
  type(' הר')
  await backup(a)
  await until(() => C.folderCopy.state === 'full')
  out.full = [C.folderCopy.state, waiting()]
  disk.error = 0
  await C.retryCopies()
  out.freed = [C.folderCopy.state, of(a).length]

  // סגירת חיבור
  const b = open()
  type('סלע')
  out.closed = await F.closeTab(b, { force: true })
  out.closedCopy = (await until(() => of(b).length === 1)) && textOf(of(b)[0]).includes('סלע')

  // חיבור שנסגר כשהכונן מנותק, והתוכנה הופעלה מחדש
  disk.state = 'missing'
  const c = open()
  type('חול')
  await F.closeTab(c, { force: true })
  await until(() => waiting() === 1)
  await wait(300) // הניסיון שבסגירה הסתיים
  stop()
  const draft = await store.getDraft(c.docId)
  disk.state = 'ok'
  stop = await C.startFolderCopies(api)
  out.restarted = [of(c).length, !!draft && of(c)[0]?.text === draft.json, waiting()]

  // קובץ מוגן: מוצפן כשהסיסמה ידועה, ולא נכתב כשהיא לא ידועה
  const { makeLock } = await import('ky/src/io/filelock.js')
  const d = open()
  d.locked = true
  type('סוד')
  await backup(d)
  await wait(300)
  out.noPassword = [of(d).length, [...C.folderCopy.locked.values()].length]
  d.lock = await makeLock('אבג')
  type('ות')
  await backup(d)
  await until(() => of(d).length === 1)
  out.locked = [of(d).length, /סודות|paragraph/.test(of(d)[0]?.text), C.folderCopy.locked.size]

  // מסמך Word נשמר כמסמך Word
  await F.openFile(new File([Uint8Array.from(atob(window.FIXW['notes4.docx']), x => x.charCodeAt(0))], 'notes4.docx'))
  await wait(800)
  type('ענן')
  await backup(app.tab)
  await until(() => of(app.tab).length === 1)
  out.word = [of(app.tab)[0]?.ext, of(app.tab)[0]?.text.startsWith('PK')]

  // היציאה מחכה לעותק, אבל לא בלי סוף
  disk.delay = 1500
  C.copyTiming.exit = 300
  type('עב')
  const from = performance.now()
  await C.copiesBeforeExit()
  out.exit = [performance.now() - from < 1200, waiting()]
  disk.delay = 0
  await until(() => !waiting())

  // כיבוי: לא נכתב דבר, ואין מה לזכור
  disk.state = 'off'
  await C.checkFolder()
  const before = disk.files.length
  type('גשם')
  await backup(app.tab)
  await wait(200)
  out.off = [disk.files.length - before, waiting()]
} finally {
  stop()
  for (const tab of app.tabs) tab.dirty = false
}
return out
