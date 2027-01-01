// קובץ שפתוח לעריכה במקום אחר, מול המפעיל עצמו: החלון "קובץ בשימוש", קריאה בלבד, הודעה כשהקובץ מתפנה, עותק ששינוייו
// נכנסים לקובץ (שלא השתנה, או ששולב עם מה שנשמר בו בינתיים), שמירה נעולה, והפעלה מחדש באמצע ההמתנה.
// ב־Windows הקובץ ננעל באמת, כמו ש־Word נועל, ורצות גם בדיקות Go של הסימן; במקום אחר תשובת המפעיל מוחלפת.
// usage: node v415inuse.js <KtavYad.html> [תמונה.png]   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky415u-')),
  home = path.join(root, 'home'),
  book = path.join(root, 'ספר'),
  build = path.join(root, 'build'),
  bin = path.join(build, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv')
for (const d of [home, build, book]) fs.mkdirSync(d, { recursive: true })
const go = path.join(__dirname, '../../source/windows-exe-go')
for (const n of fs.readdirSync(go))
  if (/\.(go|mod|sum|png|ico)$/.test(n)) fs.copyFileSync(path.join(go, n), path.join(build, n))
fs.copyFileSync(process.argv[2], path.join(build, 'KtavYad.html'))
try {
  execFileSync('go', ['build', '-o', bin, '.'], {
    cwd: build,
    stdio: 'pipe',
    env: { ...process.env, CGO_ENABLED: '0' }
  })
} catch (e) {
  console.log(JSON.stringify({ skip: 'go build failed: ' + String(e.message).split('\n')[0] }))
  process.exit(0)
}
const env = {
  ...process.env,
  KTAVYA_HOME_BASE: home,
  KTAVYA_PORT: String(47990 + Math.floor(Math.random() * 20)),
  KTAVYA_GRACE_MS: '15000', // ארוך מהטעינה מחדש גם במחשב עמוס, אחרת השרת נסגר באמצע הבדיקה
  KTAVYA_FIRST_MS: '60000'
}
const start = args =>
  new Promise((res, rej) => {
    const p = spawn(bin, ['--serve-only', ...args], { env })
    let out = ''
    p.stdout.on('data', d => {
      const m = (out += d).match(/KTAVYA_URL=(\S+)/)
      if (m) res({ p, url: m[1] })
    })
    p.on('exit', c => rej(Error('exit ' + c + ' ' + out)))
  })
const windows = process.platform === 'win32'
const ktav = (name, ...texts) =>
  JSON.stringify({
    format: 'ktav-yad',
    version: 1,
    docId: 'd-' + name,
    meta: { title: name },
    doc: {
      type: 'doc',
      content: texts.map((text, i) => ({
        type: 'paragraph',
        attrs: { id: 'p' + i },
        content: [{ type: 'text', text }]
      }))
    }
  })
const write = (name, ...texts) => {
  const file = path.join(book, name + '.ktav')
  fs.writeFileSync(file, ktav(name, ...texts))
  return file
}

// ---------- נעילה כמו של Word: קריאה מותרת, כתיבה לא ----------
const busy = new Map()
async function lock(file) {
  const base = path.basename(file),
    owner = path.join(path.dirname(file), '~$' + base.slice(2)),
    b = Buffer.alloc(162),
    who = 'משתמש אחר'
  b[0] = who.length
  b.writeUInt16LE(who.length, 54)
  b.write(who, 56, 'utf16le')
  fs.writeFileSync(owner, b)
  let ps = null
  if (windows) {
    const script = `$f=[IO.File]::Open($env:KY_LOCK,'Open','ReadWrite','Read');'ready';[Console]::In.ReadLine();$f.Close()`
    ps = spawn('powershell', ['-NoProfile', '-Command', script], { env: { ...process.env, KY_LOCK: file } })
    await new Promise((res, rej) => {
      ps.stdout.on('data', d => String(d).includes('ready') && res())
      ps.on('exit', () => rej(Error('lock failed')))
    })
  }
  busy.set(file, async () => {
    if (ps) {
      const closed = new Promise(r => ps.on('exit', r))
      ps.stdin.end('\n')
      await closed
    }
    fs.rmSync(owner)
  })
}
async function unlock(file) {
  await busy.get(file)()
  busy.delete(file)
}

const out = {}
;(async () => {
  if (windows) {
    const run = args => execFileSync('go', args, { cwd: build, stdio: 'pipe', encoding: 'utf8' })
    const log = run(['test', '-count=1', '-v', '-run', 'WordOwner|FileLocked|OpenMark', '.'])
    if ((log.match(/^--- PASS/gm) || []).length !== 3) throw Error(log)
  }
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-component-update'],
    headless: true,
    defaultViewport: { width: 1300, height: 800, deviceScaleFactor: process.argv[3] ? 2 : 1 },
    userDataDir: path.join(root, 'chrome')
  })
  const p = (await browser.pages())[0],
    errs = [],
    holds = []
  p.on('dialog', d => d.accept().catch(() => {}))
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  await p.setRequestInterception(true)
  p.on('request', r => {
    const url = r.url()
    if (url.endsWith('/api/file/hold')) holds.push(JSON.parse(r.postData()).paths.map(f => path.basename(f)))
    if (!windows && url.endsWith('/api/file/use') && busy.has(JSON.parse(r.postData()).path))
      return r.respond({
        contentType: 'application/json',
        body: JSON.stringify({ busy: true, app: 'word', by: 'משתמש אחר' })
      })
    if (!windows && url.endsWith('/api/file/write') && busy.has(JSON.parse(r.postData()).path))
      return r.respond({ status: 423, body: 'locked' })
    r.continue().catch(() => {})
  })
  const until = async (test, arg) => {
    for (let i = 0; i < 120; i++) {
      if (await p.evaluate(test, arg).catch(() => false)) return true
      await w(100)
    }
    return false
  }
  const first = write('פתוח', 'קובץ רגיל')
  const s = await start([first])
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await until(async () => (await import('ky/src/ctx.js')).app.tab?.meta.title === 'פתוח')

  // פתיחה ובחירה בחלון; choice ריק – ביטול
  const open = async (file, choice) => {
    spawn(bin, [file], { env })
    if (choice === undefined) return
    await until(() => !!document.querySelector('.dlg [name="file-in-use"]'))
    const seen = await p.evaluate(() => ({
      title: document.querySelector('.dlg h2').textContent,
      text: document.querySelector('.dlg .dlg-body p').textContent,
      options: [...document.querySelectorAll('.dlg [name="file-in-use"]')].map(i => i.value + (i.checked ? '*' : ''))
    }))
    if (choice === 'read' && process.argv[3]) await p.screenshot({ path: process.argv[3] })
    await p.evaluate(choice => {
      const button = name => [...document.querySelectorAll('.dlg .btn')].find(b => b.textContent === name)
      if (!choice) return button('ביטול').click()
      document.querySelector(`.dlg [value="${choice}"]`).click()
      button('אישור').click()
    }, choice)
    await until(() => !document.querySelector('.dlg-back'))
    // הלשונית החדשה נפתחת אחרי שהחלון נסגר, ובשרת עמוס זה נמשך
    if (choice) await until(async mode => (await import('ky/src/ctx.js')).app.tab.away?.mode === mode, choice)
    await w(400)
    return seen
  }
  const look = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      return {
        tabs: app.tabs.length,
        text: app.view.state.doc.textContent,
        editable: app.view.editable,
        bound: !!app.tab.handle,
        dirty: app.tab.dirty,
        mode: app.tab.away?.mode || '',
        bar: [...document.querySelectorAll('.alert-bar .ab-row')]
          .map(r => [r.querySelector('.ab-msg'), ...r.querySelectorAll('.btn')].map(x => x.textContent).join(' | '))
          .join('\n')
      }
    })
  const type = text =>
    p.evaluate(async text => {
      const { app } = await import('ky/src/ctx.js')
      app.view.dispatch(app.view.state.tr.insertText(text, app.view.state.doc.content.size - 1))
    }, text)
  const press = label =>
    p.evaluate(
      label => [...document.querySelectorAll('.alert-bar .btn')].find(b => b.textContent === label)?.click(),
      label
    )
  const bar = text => until(t => document.querySelector('.alert-bar').textContent.includes(t), text)
  // העותק לקריאה נסגר רק אחרי שהקובץ נפתח ונשמרה לו טיוטה, ובשרת עמוס זה נמשך יותר מהפתיחה עצמה
  const moved = () =>
    until(async () => {
      const { app } = await import('ky/src/ctx.js')
      return !!app.tab.handle && !document.querySelector('.alert-bar').textContent.includes('פנוי עכשיו')
    })
  const closeDialogs = () => p.evaluate(() => document.querySelectorAll('.dlg-back .dlg-x').forEach(b => b.click()))
  const disk = file => JSON.parse(fs.readFileSync(file, 'utf8')).doc.content.map(x => x.content?.[0]?.text || '')

  // ---------- 1. החלון, ביטול, קריאה בלבד ועריכה בעותק ----------
  const a = write('ספר נעול', 'תוכן ראשון')
  await lock(a)
  out.dialog = await open(a, '')
  out.cancelled = await look()
  await open(a, 'read')
  await type('!')
  out.read = await look()
  await press('עריכה בעותק')
  await w(300)
  await type('!')
  out.editCopy = await look()

  // ---------- 2. הודעה כשהקובץ מתפנה, ומעבר לעריכה עם מה שנשמר בו בינתיים ----------
  await open(a, 'wait')
  out.wait = await look()
  await unlock(a)
  write('ספר נעול', 'תוכן ראשון', 'נוסף במקום אחר')
  out.freed = await bar('פנוי עכשיו')
  out.freedBar = (await look()).bar
  await press('מעבר לעריכה')
  await moved()
  await w(400)
  out.editing = await look()

  // ---------- 3. הקובץ ננעל אחרי שנפתח: השמירה לא עוברת, והקובץ לא משתנה ----------
  await type(' ועוד')
  await lock(a)
  await p.evaluate(async () => (await import('ky/src/io/fileops.js')).save())
  out.saveLocked = { ...(await look()), disk: disk(a) }
  await unlock(a)
  // הקובץ השתנה בדיסק בזמן שהוא פתוח כאן
  write('ספר נעול', 'נשמר במקום אחר')
  await p.evaluate(async () => void (await import('ky/src/io/fileops.js')).save())
  await until(() => !!document.querySelector('.dlg h2'))
  out.changed = await p.evaluate(() => document.querySelector('.dlg h2')?.textContent)
  await closeDialogs()
  await w(300)
  out.changedDisk = disk(a)

  // ---------- 4. עותק לעריכה, והקובץ לא השתנה: השינויים נשמרים בו ----------
  const b = write('עותק פשוט', 'שורה')
  await lock(b)
  await open(b, 'merge')
  await type(' שלי')
  out.copy = await look()
  await unlock(b)
  out.copyFreed = await bar('אפשר לשלב')
  await press('שילוב השינויים')
  await until(async () => (await import('ky/src/ctx.js')).app.tab.dirty === false)
  out.copySaved = { ...(await look()), disk: disk(b) }

  // ---------- 5. עותק לעריכה, והפעלה מחדש באמצע; הקובץ השתנה: מסמך משולב, והקובץ לא נדרס ----------
  const c = write('לשילוב', 'פסקה ראשונה כאן', 'פסקה שנייה כאן')
  await lock(c)
  await open(c, 'merge')
  await type(' שלי')
  const draft = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    await (await import('ky/src/io/fileops.js')).saveDraft(app.tab)
    return app.tab.docId
  })
  // הסימון "נסגרה כראוי" נכתב לשרת בזמן היציאה. בשרת עמוס הדף החדש קורא לפניו, ואז מוצגת הודעה אחרת במקום הפס
  await p.evaluate(async () => {
    const { ls } = await import('ky/src/io/disk.js')
    ls.removeItem('ktav-studio-running')
    await new Promise(r => queueMicrotask(() => ls.whenFlushed(r)))
  })
  await p.reload({ waitUntil: 'domcontentloaded' })
  await until(async () => (await import('ky/src/ctx/runtime.js')).runtime.ready)
  await p.evaluate(async id => (await import('ky/src/io/fileops.js')).openDraft(id), draft)
  out.restored = (await look()).mode
  await unlock(c)
  write('לשילוב', 'פסקה ראשונה כאן שלהם', 'פסקה שנייה כאן')
  await bar('אפשר לשלב')
  await press('שילוב השינויים')
  await until(async () => (await import('ky/src/ctx.js')).app.tab.meta.title.startsWith('שילוב'))
  await w(500)
  await closeDialogs()
  out.merged = { ...(await look()), disk: disk(c) }
  out.authors = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      { changesIn } = await import('ky/src/editor/track/list.js')
    return changesIn(app.view.state.doc).map(({ author, kind, text }) => [author, kind, text])
  })

  // ---------- 6. מסמך Word ----------
  const d = path.join(book, 'מסמך של Word.docx')
  fs.copyFileSync(path.join(__dirname, '../shared/notes-foreign.docx'), d)
  await lock(d)
  await open(d, 'wait')
  const word = await look()
  out.word = { editable: word.editable, bound: word.bound, mode: word.mode, bar: word.bar }
  await unlock(d)
  await bar('פנוי עכשיו')
  await press('מעבר לעריכה')
  await moved()
  await w(400)
  const edit = await look()
  out.wordEditing = { editable: edit.editable, bound: edit.bound, mode: edit.mode }
  // אותו מסמך שוב, עם שינויים שלא נשמרו: עוברים אליו ולא פותחים עותק
  await type('א')
  await open(d)
  await w(1000)
  out.wordAgain = (await look()).tabs === edit.tabs
  out.held = holds.at(-1).sort()
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
  s.p.kill()
  await w(300)
  fs.rmSync(root, { recursive: true, force: true })
})().catch(e => {
  console.error(JSON.stringify(out, null, 1), e)
  process.exit(1)
})
