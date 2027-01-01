// השרת המקומי של המפעיל, מקצה לקצה: פתיחת קובץ מהמפעיל ושמירה ישירה אליו (אטומית), טיוטות והעדפות בדיסק,
// שחזור אחרי רענון (כולל שמירה לאותו קובץ), חלון יחיד (הפעלה שנייה מעבירה קובץ לחלון הפתוח), אבטחה (סיסמה, Host, Origin,
// נתיבים מותרים), כיבוי אחרי סגירת החלון, והעברת טיוטות מהגרסה הישנה (file://).
// usage: node server39.js <launcher-binary>   (הבינארי נבנה ל־Linux מ־windows-exe-go עם KtavYad.html מוטמע)
const puppeteer = require('puppeteer-core'),
  opened = require('./opened.js'),
  fs = require('fs'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
// כשמקבלים KtavYad.html (כמו ב־run-all) בונים את המפעיל ל־Linux בתיקייה זמנית (דרוש go)
let bin = process.argv[2]
const htmlPath = bin && bin.endsWith('.html') ? bin : path.join(__dirname, '../../source/KtavYad.html')
if (!bin || bin.endsWith('.html')) {
  const src = path.join(__dirname, '../../source/windows-exe-go'),
    tmp = fs.mkdtempSync('/tmp/ky39b-')
  for (const n of fs.readdirSync(src))
    if (/\.(go|mod|sum|png|ico)$/.test(n)) fs.copyFileSync(path.join(src, n), path.join(tmp, n))
  fs.copyFileSync(bin || path.join(__dirname, '../../source/KtavYad.html'), path.join(tmp, 'KtavYad.html'))
  try {
    execFileSync('go', ['build', '-o', path.join(tmp, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv'), '.'], {
      cwd: tmp,
      stdio: 'pipe',
      env: {
        ...process.env,
        ...(process.platform === 'win32' ? {} : { GOOS: 'linux', GOARCH: 'amd64' }),
        CGO_ENABLED: '0'
      }
    })
  } catch (e) {
    console.log(JSON.stringify({ skip: 'go build failed: ' + String(e.message).split('\n')[0] }))
    process.exit(0)
  }
  bin = path.join(tmp, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv')
}
const w = ms => new Promise(r => setTimeout(r, ms))
const home = path.resolve('/tmp/ky39-' + Date.now())
fs.mkdirSync(home, { recursive: true })
const PORT = 47960 + Math.floor(Math.random() * 20)
const env = {
  ...process.env,
  KTAVYA_HOME_BASE: home,
  KTAVYA_PORT: String(PORT),
  KTAVYA_GRACE_MS: '10000', // ארוך מהרענון גם במחשב עמוס, אחרת השרת נסגר באמצע הבדיקה
  KTAVYA_FIRST_MS: '60000'
}
function start(args, extra = {}) {
  const p = spawn(bin, ['--serve-only', ...args], { env: { ...env, ...extra } })
  let out = ''
  return new Promise((res, rej) => {
    p.stdout.on('data', d => {
      out += d
      const m = out.match(/KTAVYA_URL=(\S+)/)
      if (m) res({ p, url: m[1] })
    })
    p.on('exit', c => rej(Error('exit ' + c + ' ' + out)))
    setTimeout(() => rej(Error('timeout ' + out)), 8000)
  })
}
const alive = pid => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
;(async () => {
  const out = {}
  const docA = path.join(home, 'ספר א.ktav')
  // קובץ כתביא קטן
  fs.writeFileSync(
    docA,
    JSON.stringify({
      format: 'ktav-yad',
      version: 1,
      meta: { title: 'ספר א' },
      doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'טקסט מקורי' }] }] }
    })
  )
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files', '--disable-component-update'],
    headless: true,
    userDataDir: home + '/chrome'
  })
  const p = (await b.pages())[0]
  p.on('dialog', d => d.accept().catch(() => {}))
  const errs = []
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  const cspMsgs = []
  p.on('console', m => {
    if (/Content Security Policy/i.test(m.text())) cspMsgs.push(m.text().slice(0, 160))
  })
  if (process.env.DBG) {
    p.on('console', m => console.log('C', m.text().slice(0, 160)))
    p.on('framenavigated', f => console.log('NAV', f.url().slice(0, 90)))
  }
  // ---- 1. העברת טיוטות מהגרסה הישנה (file://)
  const old = path.join(home, 'KtavYad-Studio')
  fs.mkdirSync(old, { recursive: true })
  const html = fs.readFileSync(htmlPath)
  fs.writeFileSync(path.join(old, 'KtavYad.html'), html)
  await p.goto(require('url').pathToFileURL(path.resolve(old, 'KtavYad.html')).href, { waitUntil: 'domcontentloaded' })
  await opened(p, 2500)
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { schema } = await import('ky/src/doc/schema.js')
    const v = app.view
    v.dispatch(v.state.tr.insertText('טיוטה ישנה מהדפדפן', 1))
    app.tab.meta.title = 'ישן'
    const F = await import('ky/src/io/fileops.js')
    await F.saveDraft()
    app.prefs.theme = 'sepia'
    app.savePrefs()
  })
  await w(500)
  fs.writeFileSync(path.join(old, 'runs.txt'), '3')
  let s1 = await start([docA])
  if (process.env.DBG) console.log('URL', s1.url.slice(0, 200), fs.readdirSync(old))
  out.migrateUrl = s1.url.startsWith('file://') && s1.url.includes('migrate.html')
  await p.goto(s1.url, { waitUntil: 'domcontentloaded' })
  await opened(p, 4500)
  const r1 = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    return {
      disk: app.disk.on,
      url: location.href,
      titles: app.tabs.map(t => t.meta.title),
      theme: app.prefs.theme,
      active: app.tab.meta.title,
      file: app.tab.fileName,
      handleDisk: !!app.tab.handle?.disk,
      toast: [...document.querySelectorAll('.toast')]
        .map(t => t.textContent)
        .join('|')
        .includes('הועברו')
    }
  })
  out.migrated = {
    disk: r1.disk,
    noToken: !r1.url.includes('t='),
    hasOld: r1.titles.includes('ישן'),
    theme: r1.theme,
    toast: r1.toast
  }
  out.opened = { active: r1.active, file: r1.file, handleDisk: r1.handleDisk }
  // ---- 2. שמירה ישירה לקובץ (Ctrl+S) – אטומית, בלי קבצים זמניים
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const v = app.view
    v.dispatch(v.state.tr.insertText('תוספת ', 1))
    v.focus()
  })
  await p.keyboard.down('Control')
  await p.keyboard.press('KeyS')
  await p.keyboard.up('Control')
  await w(1500)
  const saved = JSON.parse(fs.readFileSync(docA, 'utf8'))
  out.saveDirect = JSON.stringify(saved.doc).includes('תוספת')
  out.noTmp = fs.readdirSync(home).filter(n => n.includes('ktavya-tmp')).length === 0
  // ---- 3. טיוטות והעדפות בדיסק
  await w(1800)
  const kv = fs
    .readdirSync(path.join(home, 'Ktavya', 'data', 'kv'))
    .map(n => Buffer.from(n.replace(/\.json$/, ''), 'base64url').toString())
  out.kv = { drafts: kv.filter(k => k.startsWith('d/')).length >= 2, prefs: kv.includes('ls/ktav-studio-prefs') }
  // ---- 4. אבטחה מתוך הדף ומבחוץ
  // פריט שמור: נכתב בתיקייה של הפרופיל, שינוי כפול נשמר לצידו, ופריט שהשתנה לא נמחק
  out.items = await p.evaluate(async () => {
    const { listItems, saveItem, removeItem } = await import('ky/src/io/useritems.js')
    const { changeItem, newItem } = await import('ky/src/shared/useritems.js')
    const first = await saveItem(null, newItem('search', 's1', 'ענף', { find: 'ענף' }))
    await saveItem(first, changeItem(first.item, { name: 'עלה', data: { find: 'עלה' } }))
    const copy = await saveItem(first, changeItem(first.item, { data: { find: 'אבן' } }))
    const { entries, unread } = await listItems('search')
    return [
      copy.copied,
      entries.map(e => [e.item.name, e.item.data.find]),
      unread,
      await removeItem(first),
      await removeItem(entries[0])
    ]
  })
  out.itemFiles = fs.readdirSync(path.join(home, 'Ktavya', 'searches')).map(n => n.replace(/-u\w+/, '-u'))

  out.security = await p.evaluate(async () => {
    const { disk } = await import('ky/src/io/disk.js')
    const st = async (u, h, b) => (await fetch(u, { method: 'POST', headers: h, body: JSON.stringify(b || {}) })).status
    return {
      noToken: await st('/api/ping', {}),
      badToken: await st('/api/ping', { 'X-Ktavya-Token': 'x' }),
      good: await st('/api/ping', { 'X-Ktavya-Token': disk.token }),
      readEtc: await st('/api/file/read', { 'X-Ktavya-Token': disk.token }, { path: '/etc/passwd' }),
      writeEtc: await st('/api/file/write', { 'X-Ktavya-Token': disk.token }, { path: '/tmp/evil.txt', b64: 'eA==' }),
      handoffFromPage: await st('/api/handoff', { 'X-Ktavya-Token': disk.token }, { path: '/etc/passwd' })
    }
  })
  const tok = s1.url.match(/[#&]t=([0-9a-f]+)/)?.[1] || ''
  const curl = args => {
    try {
      return execFileSync('curl', [
        '-s',
        '-o',
        process.platform === 'win32' ? 'NUL' : '/dev/null',
        '-w',
        '%{http_code}',
        ...args
      ]).toString()
    } catch (e) {
      return 'err'
    }
  }
  out.security.badHost = curl([
    '-H',
    'Host: evil.example',
    '-X',
    'POST',
    '-H',
    'X-Ktavya-Token: ' + tok,
    `http://127.0.0.1:${PORT}/api/ping`
  ])
  out.security.badOrigin = curl([
    '-H',
    'Origin: http://evil.example',
    '-X',
    'POST',
    '-H',
    'X-Ktavya-Token: ' + tok,
    `http://127.0.0.1:${PORT}/api/ping`
  ])
  // ב־Windows אין /proc/net/tcp – בודקים ב־netstat שהשרת מאזין רק ל־127.0.0.1
  if (process.platform === 'win32') {
    const rows = execFileSync('netstat', ['-ano'])
      .toString()
      .split('\n')
      .map(l => l.trim().split(/\s+/))
      .filter(c => c[0] === 'TCP' && c[1] && c[1].endsWith(':' + PORT) && c[3] === 'LISTENING')
    out.security.listenLocalOnly = rows.length > 0 && rows.every(c => c[1] === '127.0.0.1:' + PORT)
  } else {
    const hx = PORT.toString(16).toUpperCase().padStart(4, '0')
    const rows = (
      fs.readFileSync('/proc/net/tcp', 'utf8') +
      (fs.existsSync('/proc/net/tcp6') ? fs.readFileSync('/proc/net/tcp6', 'utf8') : '')
    )
      .split('\n')
      .map(l => l.trim().split(/\s+/))
      .filter(c => c[1] && c[1].endsWith(':' + hx) && c[3] === '0A')
    out.security.listenLocalOnly = rows.length > 0 && rows.every(c => c[1] === '0100007F:' + hx)
  }
  // ---- 5. רענון: השחזור מהדיסק, והשמירה עדיין לאותו קובץ
  await p.reload({ waitUntil: 'domcontentloaded' })
  await opened(p, 4000)
  const r5 = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const t = app.tabs.find(t => t.meta.title === 'ספר א')
    return { disk: app.disk.on, found: !!t, handleDisk: !!t?.handle?.disk, path: t?.handle?.path || '' }
  })
  out.reload = r5.disk && r5.found && r5.handleDisk
  // CSP – קוד בדף לא יכול לשלוח מידע לשרת זר; התוכנה עצמה (טעינה, שחזור, שמירה) בלי שום חסימה
  const appViolations = cspMsgs.length
  out.cspBlocks = await p.evaluate(async () => {
    let v = 0
    document.addEventListener('securitypolicyviolation', () => v++)
    try {
      await fetch('https://example.com/x?leak=1')
    } catch {}
    await new Promise(r => setTimeout(r, 200))
    return v > 0
  })
  out.cspAppClean = appViolations === 0
  // ---- 6. חלון יחיד: הפעלה שנייה עם קובץ אחר
  const docB = path.join(home, 'ספר ב.ktav')
  fs.writeFileSync(
    docB,
    JSON.stringify({
      format: 'ktav-yad',
      version: 1,
      meta: { title: 'ספר ב' },
      doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'ב' }] }] }
    })
  )
  const second = spawn(bin, [docB], { env })
  let secondExit = null
  second.on('exit', c => (secondExit = c))
  await w(3500)
  for (let i = 0; i < 100 && secondExit === null; i++) await w(200)
  await opened.until(p, () => window.__ky.tabs.some(t => t.meta.title === 'ספר ב'))
  out.handoff = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    return app.tabs.some(t => t.meta.title === 'ספר ב' && t.handle?.disk)
  })
  out.secondExited = secondExit === 0
  // ---- 7. כיבוי: סוגרים את הדף, השרת נסגר אחרי זמן החסד
  await p.goto('about:blank')
  for (let i = 0; i < 150 && alive(s1.p.pid); i++) await w(200)
  out.shutdown = !alive(s1.p.pid)
  // סגירת הדף מוחקת את סימון הריצה גם בדיסק (אחרת בכל פתיחה: "לא נסגרה כראוי")
  out.cleanExitMark = !fs
    .readdirSync(path.join(home, 'Ktavya', 'data', 'kv'))
    .map(n => Buffer.from(n.replace(/\.json$/, ''), 'base64url').toString())
    .includes('ls/ktav-studio-running')
  out.serverJsonRemoved = !fs.existsSync(path.join(home, 'Ktavya', 'data', 'server.json'))
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  const bad = JSON.stringify(out).match(/false/g)
  if (bad || errs.length) process.exitCode = 1
  await b.close()
  try {
    s1.p.kill()
  } catch {}
})().catch(e => {
  console.error(e)
  process.exit(1)
})
