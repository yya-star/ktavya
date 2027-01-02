// חזרה לחלון אחרי גלילה: הדף נשאר במקום שגללו אליו ולא קופץ אל הסמן, ולכן לחיצה מיד אחרי החזרה נוחתת במה שרואים.
// בכתיבה על הדף וב"עמודי Word", מול המפעיל עצמו. הקלדה עדיין גוללת אל הסמן,
// וכך גם חזרה לעורך אחרי שהסמן זז מתוך החיפוש.
// usage: node v449windowback.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky449b-')),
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
  KTAVYA_PORT: String(47975 + Math.floor(Math.random() * 15)),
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
  const file = path.join(root, 'מסמך.docx')
  fs.copyFileSync(path.join(__dirname, '../fixtures/wordmode/tablefit.docx'), file)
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
  const until = async (test, arg) => {
    for (let i = 0; i < 200; i++) {
      if (await p.evaluate(test, arg)) return true
      await w(100)
    }
    return false
  }
  const s = await start([file])
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  await until(async () => !!(await import('ky/src/ctx.js')).app.meta?.word)
  // ההעדפות נטענות מהמפעיל אחרי פתיחת הקובץ
  await w(1500)
  const other = await browser.newPage()
  await p.bringToFront()
  /** גלילה לסוף, יציאה ללשונית אחרת, חזרה, ואחר כך הקלדה */
  const leave = async pane => {
    const top = () => p.evaluate(q => Math.round(document.querySelector(q).scrollTop), pane)
    const o = {}
    await p.evaluate(async q => {
      const { docState } = await import('ky/src/ctx/doc.js')
      docState.view.focus({ preventScroll: true })
      await new Promise(r => setTimeout(r, 400))
      const e = document.querySelector(q)
      e.scrollTop = e.scrollHeight
    }, pane)
    await w(400)
    const was = await top()
    o.scrolled = was > 400
    await other.bringToFront()
    await w(200)
    o.left = await p.evaluate(() => !document.hasFocus())
    await p.bringToFront()
    await w(600)
    o.back = await p.evaluate(() => document.hasFocus())
    o.stayed = (await top()) === was
    await p.keyboard.type('א')
    await w(600)
    o.typingFollows = (await top()) < 200
    return o
  }
  const run = name => p.evaluate(async n => void (await import('ky/src/commands.js')).runCommand(n), name)
  await p.click('[data-write=word]')
  await until(() => !!document.querySelector('.wp-sheet canvas'))
  out.word = await leave('.wp-pane')
  await p.evaluate(async () => {
    const F = await import('ky/src/io/fileops.js'),
      { schema: S } = await import('ky/src/doc/schema.js'),
      model = await import('ky/src/doc/model.js'),
      N = S.nodes,
      T = 'ענף ועלה בגינה ליד שער ירוק ופרח קטן על אבן לבנה בדרך אל הנחל '.repeat(12)
    const ps = Array.from({ length: 30 }, (_, i) =>
      N.paragraph.create({ id: 'p' + i }, S.text((i === 28 ? 'תפוזים ' : '') + T))
    )
    F.addTab(F.makeTab(N.doc.create(null, ps), model.newDocMeta('בדיקה')))
  })
  await run('view_onpage')
  await until(async () => {
    const { services } = await import('ky/src/ctx/services.js'),
      { docState } = await import('ky/src/ctx/doc.js')
    return !services.pv.state.running && services.pv.onPage.shown === docState.view.state.doc
  })
  await w(300)
  out.onPage = await leave('.pages-pane')
  // מוצאים מילה בחיפוש, והמיקוד חוזר לעורך ב־Tab
  const place = () =>
    p.evaluate(async () => {
      const { docState } = await import('ky/src/ctx/doc.js')
      const { from, to } = docState.view.state.selection
      return {
        found: docState.view.state.doc.textBetween(from, to),
        focus: docState.view.hasFocus(),
        top: Math.round(document.querySelector('.pages-pane').scrollTop)
      }
    })
  await p.keyboard.down('Control')
  await p.keyboard.press('f')
  await p.keyboard.up('Control')
  await w(400)
  await p.keyboard.type('תפוזים')
  await p.keyboard.press('Enter')
  await w(600)
  const inSearch = await place()
  let back = inSearch
  for (let i = 0; i < 20 && !back.focus; i++) {
    await p.keyboard.press('Tab')
    await w(100)
    back = await place()
  }
  await w(400)
  back = await place()
  out.search = { found: inSearch.found, outside: !inSearch.focus, back: back.focus, follows: back.top > 2000 }
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
  s.p.kill()
  await w(300)
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  process.exit(0)
})().catch(e => {
  console.log(JSON.stringify({ error: String(e.stack || e).slice(0, 400) }))
  process.exit(1)
})
