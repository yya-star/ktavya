// קובץ שנפתח בלחיצה כפולה ומגיע לאט: עד שהוא מוצג ההקלדה ו־Ctrl+S לא נכנסים לדף או לחיבור שמאחוריו,
// גם בפתיחת התוכנה וגם כשהיא כבר פתוחה. קובץ שנעלם משחרר את החלון, ועל טיוטה שלא נשמרה לאותו קובץ מודיעים.
// usage: node server400wait.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky400w-')),
  home = path.join(root, 'home'),
  build = path.join(root, 'build'),
  bin = path.join(build, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv')
fs.mkdirSync(home)
fs.mkdirSync(build)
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
  KTAVYA_PORT: String(47930 + Math.floor(Math.random() * 20)),
  KTAVYA_GRACE_MS: '1500',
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
const write = (name, text) => {
  const file = path.join(home, name + '.ktav')
  const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }
  fs.writeFileSync(
    file,
    JSON.stringify({ format: 'ktav-yad', version: 1, docId: 'd' + name.length, meta: { title: name }, doc })
  )
  return file
}
const DELAY = 3500
;(async () => {
  const out = {},
    a = write('ספר א', 'תוכן ראשון'),
    b = write('ספר שני', 'תוכן שני'),
    gone = write('ספר שנמחק', 'תוכן')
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
  let slow = true,
    asked = 0
  await p.setRequestInterception(true)
  p.on('request', async r => {
    if (slow && r.url().endsWith('/api/pending')) {
      asked++
      await w(DELAY)
    }
    r.continue().catch(() => {})
  })
  const typeAndSave = async text => {
    await p.keyboard.type(text)
    await p.keyboard.down('Control')
    await p.keyboard.press('KeyS')
    await p.keyboard.up('Control')
  }
  const look = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const text = t => (t === app.tab ? app.view.state.doc : t.state.doc).textContent
      return {
        wait: !!document.querySelector('.file-wait'),
        active: app.tab?.meta.title,
        text: app.tab && text(app.tab),
        wrong: app.tabs.some(t => text(t).includes('שגוי')),
        toast: [...document.querySelectorAll('.toast')].map(t => t.textContent).join('|')
      }
    })
  const until = async test => {
    for (let i = 0; i < 120; i++) {
      const s = await look()
      if (test(s)) return s
      await w(100)
    }
    return look()
  }
  const pick = ({ active, text, wrong }) => ({ active, text, wrong })

  // הקובץ מגיע אחרי שהעורך כבר מוכן
  let s = await start([a])
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  await w(1500)
  out.waitAtStart = (await look()).wait
  await typeAndSave('שגוי')
  out.first = pick(await until(x => x.active === 'ספר א' && !x.wait))
  await w(300)
  await typeAndSave('המשך ')
  await w(1200)
  out.afterOpen = { text: (await look()).text, saved: JSON.parse(fs.readFileSync(a)).doc.content[0].content[0].text }

  // רושם כבר פתוח, ונלחץ קובץ אחר
  const before = asked
  spawn(bin, [b], { env })
  for (let i = 0; i < 80 && asked === before; i++) await w(50)
  await w(300)
  out.waitWhenOpen = (await look()).wait
  await typeAndSave('שגוי')
  out.second = pick(await until(x => x.active === 'ספר שני' && !x.wait))
  out.files = [a, b].map(f => fs.readFileSync(f, 'utf8').includes('שגוי'))

  // הקובץ נמחק לפני שנקרא
  const was = asked
  spawn(bin, [gone], { env })
  for (let i = 0; i < 80 && asked === was; i++) await w(50)
  fs.rmSync(gone)
  const failed = await until(x => x.toast.includes('לא ניתן לפתוח'))
  out.gone = { told: failed.toast.includes('לא ניתן לפתוח'), wait: (await until(x => !x.wait)).wait }

  // שינוי שנשאר רק בטיוטה, ואחר כך לחיצה על אותו קובץ
  slow = false
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const F = await import('ky/src/io/fileops.js')
    app.prefs.startScreen = true
    app.savePrefs()
    app.view.dispatch(app.view.state.tr.insertText('טיוטה ', 1))
    await F.saveDraft()
  })
  await w(1200)
  await p.goto('about:blank')
  for (let i = 0; i < 100 && s.p.exitCode === null; i++) await w(100)
  s = await start([b])
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  const again = await until(x => x.active === 'ספר שני' && !x.wait && x.toast.includes('בגרסאות'))
  out.unsaved = {
    text: again.text,
    told: again.toast.includes('בגרסאות'),
    kept: await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const { store } = await import('ky/src/io/storage.js')
      const list = await store.versions(app.tab.docId)
      for (const v of list) if (JSON.stringify(await store.getVersion(v.vid ?? v.id)).includes('טיוטה ')) return true
      return false
    })
  }
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
  if (s.p.exitCode === null) s.p.kill()
  await new Promise(done => (s.p.exitCode === null ? s.p.once('exit', done) : done()))
  try {
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
  } catch {} // Chrome עוד מחזיק לפעמים קובץ בתיקייה הזמנית
})().catch(e => {
  console.error(e)
  process.exit(1)
})
