// התבנית "Word" בחלונית העימוד, מול המפעיל עצמו: העמודים מצוירים, כל ההערות בתחתית העמוד, שינוי בטקסט מגיע אליהם,
// החיבור וההדפסה לא משתנים, ויציאה ממנה או נפילה של המנוע מחזירות את התבנית של החיבור.
// usage: node v421wordpane.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky421p-')),
  home = path.join(root, 'home'),
  build = path.join(root, 'build'),
  bin = path.join(build, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv')
for (const d of [home, build]) fs.mkdirSync(d, { recursive: true })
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
  KTAVYA_PORT: String(47980 + Math.floor(Math.random() * 15)),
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
;(async () => {
  const out = {}
  const file = path.join(root, 'חיבור.ktav')
  fs.copyFileSync(path.join(__dirname, '../../examples/large.ktav'), file)
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-component-update'],
    headless: true,
    defaultViewport: { width: 1300, height: 800 },
    userDataDir: path.join(root, 'chrome')
  })
  const p = (await browser.pages())[0],
    errs = []
  p.on('dialog', d => d.accept().catch(() => {}))
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  const until = async test => {
    for (let i = 0; i < 200; i++) {
      if (await p.evaluate(test)) return true
      await w(100)
    }
    return false
  }
  const s = await start([file])
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  await until(async () => (window.__app = (await import('ky/src/ctx.js')).app).tab?.name?.includes('חיבור') !== false)
  await p.evaluate(() => window.__app.ui.setView('split'))
  const book = () => !!document.querySelector('.pages-wrap .page') && !document.querySelector('.wp-shell'),
    word = () => !!document.querySelector('.wp-shell canvas'),
    state = () =>
      p.evaluate(() => [
        document.querySelector('.tpl-sel').value,
        JSON.stringify(window.__app.meta),
        window.__app.tab.dirty
      ])
  await until(book)
  const before = await state()
  out.listed = await p.evaluate(() => {
    const o = document.querySelector('.tpl-sel option[value=__word]')
    return !o.hidden && o.text
  })
  await p.select('.tpl-sel', '__word')
  out.drawn = await until(word)
  const engine = calls => p.evaluate(c => window.__app.pv.sheets.engine.run(c), calls)
  out.notesBelow = await p.evaluate(async () => {
    const [notes] = await window.__app.pv.sheets.engine.run([['paragraphs']])
    // הערות שעוברות לסוף החיבור מקבלות שם כותרת בשם של סוג ההערות
    return !notes.some(x => window.__app.meta.systems.some(sys => sys.name === x[1].trim()))
  })
  const now = await state()
  out.documentSame = now[1] === before[1] && now[2] === before[2]
  await p.evaluate(() => window.__app.view.dispatch(window.__app.view.state.tr.insertText('מילהחדשה ', 2)))
  out.follows = false
  for (let i = 0; i < 100 && !out.follows; i++) {
    await w(100)
    out.follows = (await engine([['paragraphs']]))[0].some(x => x[1].includes('מילהחדשה'))
  }
  await p.select('.tpl-sel', before[0])
  out.back = await until(book)
  out.backSame = (await state())[1] === before[1]
  // ההדפסה לפי התבנית של החיבור גם כשמוצגת "Word"
  await p.select('.tpl-sel', '__word')
  await until(word)
  await p.evaluate(() => window.__app.pv.run(true))
  out.printsBook = (await until(book)) && (await state())[0] === before[0]
  await p.select('.tpl-sel', '__word')
  await until(word)
  await p.evaluate(() => {
    window.__app.pv.sheets.engine.stop()
    window.__app.view.dispatch(window.__app.view.state.tr.insertText('ועוד ', 2))
  })
  out.fellBack = (await until(book)) && (await state())[0] === before[0]
  out.told = await p.evaluate(() =>
    [...document.querySelectorAll('.toast')].some(t => t.textContent.includes('"Word"'))
  )
  out.errors = errs
  await browser.close()
  s.p.kill()
  await w(300)
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  console.log(JSON.stringify(out))
  process.exit(0)
})().catch(e => {
  console.log(JSON.stringify({ error: String(e).slice(0, 300) }))
  process.exit(1)
})
