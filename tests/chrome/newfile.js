// שמירה ראשונה של חיבור בקובץ שעוד לא קיים, כמו בתוכנה המותקנת: חלון השמירה מחזיר נתיב של המפעיל (windows-wails/bridge.js),
// והמפעיל יוצר את הקובץ. קובץ שנוצר שם בינתיים לא נדרס.
// usage: node newfile.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky-new-')),
  home = path.join(root, 'home'),
  docs = path.join(root, 'docs'),
  build = path.join(root, 'build'),
  bin = path.join(build, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv')
for (const d of [home, docs, build]) fs.mkdirSync(d)
const go = path.join(__dirname, '../../source/windows-exe-go')
for (const n of fs.readdirSync(go))
  if (/\.(go|mod|sum|png|ico)$|^word-pages/.test(n)) fs.copyFileSync(path.join(go, n), path.join(build, n))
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
  KTAVYA_PORT: String(48030 + Math.floor(Math.random() * 15)),
  KTAVYA_GRACE_MS: '1500',
  KTAVYA_FIRST_MS: '60000'
}
const start = file =>
  new Promise((res, rej) => {
    const p = spawn(bin, ['--serve-only', file], { env })
    let out = ''
    p.stdout.on('data', d => {
      const m = (out += d).match(/KTAVYA_URL=(\S+)/)
      if (m) res({ p, url: m[1] })
    })
    p.on('exit', c => rej(Error('exit ' + c + ' ' + out)))
  })
;(async () => {
  const out = {},
    file = path.join(docs, 'ראשון.ktav')
  // המפעיל כותב רק בנתיב שאושר. כאן הוא מאושר בפתיחה, והקובץ יורד לפני השמירה
  fs.copyFileSync(path.join(__dirname, '../../examples/writing.ktav'), file)
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-component-update'],
    headless: true,
    userDataDir: path.join(root, 'chrome')
  })
  const p = (await browser.pages())[0],
    errs = []
  p.on('dialog', d => d.accept().catch(() => {}))
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  const s = await start(file)
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  await p.waitForFunction(async () => !!(window.__app = (await import('ky/src/ctx.js')).app).tab?.fileName)
  fs.rmSync(file)
  // שמירה של לשונית חדשה, עד שהתוצאה ידועה. הידית כמו ב־bridge.js: קובץ שעוד לא קיים נקרא כריק
  const save = (text, appears) =>
    p.evaluate(
      async (text, file, appears) => {
        const F = await import('ky/src/io/fileops.js'),
          { newDocMeta } = await import('ky/src/doc/model.js'),
          { DiskHandle } = await import('ky/src/io/disk.js'),
          app = window.__app,
          doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }
        for (const t of [...app.tabs]) await F.closeTab(t, { force: true })
        F.addTab(F.makeTab(app.view.state.schema.nodeFromJSON(doc), newDocMeta('חדש')))
        window.showSaveFilePicker = async () => {
          const handle = new DiskHandle(file),
            read = handle.getFile.bind(handle)
          handle.getFile = async () => {
            try {
              const found = await read()
              if (!appears) handle.getFile = read
              return appears ? new File([], handle.name, { lastModified: 0 }) : found
            } catch (e) {
              if (e.status !== 404) throw e
              return new File([], handle.name, { lastModified: 0 })
            }
          }
          return handle
        }
        return F.saveAs()
      },
      text,
      file,
      !!appears
    )
  const has = text => fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes(text)
  out.created = [await save('תפוז ראשון'), has('תפוז ראשון')]
  out.savedAgain = await p.evaluate(async () => {
    const F = await import('ky/src/io/fileops.js'),
      { view } = window.__app
    view.dispatch(view.state.tr.insertText('ועוד ', 1))
    return F.save()
  })
  out.updated = has('ועוד תפוז')
  // הקובץ נוצר במקום אחר אחרי שנבדק שהוא לא קיים
  fs.writeFileSync(file, 'של מישהו אחר')
  out.appeared = [await save('לא להיכתב', true), fs.readFileSync(file, 'utf8')]
  out.left = fs.readdirSync(docs)
  out.errors = errs
  await browser.close()
  s.p.kill()
  await new Promise(done => setTimeout(done, 300))
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  console.log(JSON.stringify(out, null, 1))
  process.exit(0)
})().catch(e => {
  console.log(JSON.stringify({ error: String(e).slice(0, 300) }))
  process.exit(1)
})
