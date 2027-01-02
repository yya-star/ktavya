// נוסחאות במסמך Word, מול המפעיל עצמו (tests/fixtures/wordmode/make_formulas.py): המבנה מוצג בחלון הכתיבה, הנוסח בשורה אחת,
// ארוכה נשברת בין האיברים, וב"עמודי Word" הסמן ולחיצה כפולה מוצאים אותן. usage: node v450formulas.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky450-')),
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
  KTAVYA_PORT: String(48030 + Math.floor(Math.random() * 15)),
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
  fs.copyFileSync(path.join(__dirname, '../fixtures/wordmode/formulas.docx'), file)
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
  await until(async () => !!(await import('ky/src/ctx.js')).app.meta?.word)
  // ההעדפות נטענות מהמפעיל אחרי פתיחת הקובץ
  await w(1500)
  Object.assign(
    out,
    await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js'),
        shape = n =>
          n.children.length
            ? n.localName + '(' + [...n.children].map(shape).join(' ') + ')'
            : n.textContent || n.localName
      const labels = []
      app.view.state.doc.descendants(n => void (n.attrs.math && labels.push(n.attrs.label)))
      const all = [...app.view.dom.querySelectorAll('.wo-math')],
        page = all[0].closest('.ProseMirror').getBoundingClientRect(),
        long = all.find(x => x.children.length > 1)
      return {
        labels,
        shapes: all.filter(x => x !== long).map(x => [...x.children].map(shape).join(' | ')),
        // ארוכה עומדת בכמה שורות ולא יוצאת מהדף
        long: [
          new Set([...long.children].map(x => Math.round(x.getBoundingClientRect().bottom / 8))).size > 1,
          [...long.children].every(x => x.getBoundingClientRect().left >= page.left - 1)
        ],
        // השבר נמדד: המונה מעל המכנה
        fraction: (([a, b]) => a.getBoundingClientRect().bottom <= b.getBoundingClientRect().top + 1)(
          all[0].querySelector('mfrac').children
        ),
        own: all.slice(-2).map(x => x.className.replace('word-object wo-math ', ''))
      }
    })
  )
  await p.click('[data-write=word]')
  out.drawn = await until(() => !!document.querySelector('.wp-sheet canvas'))
  await p.evaluate(async () => (await import('ky/src/ctx.js')).app.wordPages.view.settled())
  // לכל מקום בפסקאות: המקום בעמודים, ובחזרה
  out.places = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      v = app.wordPages.view
    let all = 0,
      wrong = 0
    app.view.state.doc.forEach((n, pos) => {
      for (let i = 0; i <= n.content.size; i++) {
        const at = v.toPages(pos + 1 + i)
        all++
        if (!at || v.toDocument(at) !== pos + 1 + i) wrong++
      }
    })
    return [all, wrong, v.places.pages.map(x => x.text.replaceAll('\ufffc', '#')).join('|')]
  })
  // לחיצה כפולה באמצע הנוסחה הראשונה בוחרת אותה, ומחיקה מוחקת אותה כולה
  const spot = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      { TextSelection } = await import('prosemirror-state'),
      v = app.wordPages.view,
      wait = ms => new Promise(r => setTimeout(r, ms)),
      sides = []
    let at = 0
    app.view.state.doc.descendants((n, pos) => void (!at && n.attrs.math && (at = pos)))
    app.view.focus()
    for (const pos of [at, at + 1]) {
      app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, pos)))
      await wait(500)
      sides.push(v.caret.getBoundingClientRect())
    }
    return { at, x: (sides[0].left + sides[1].left) / 2, y: sides[0].top + sides[0].height / 2 }
  })
  await p.mouse.click(spot.x, spot.y, { clickCount: 2 })
  await w(600)
  out.chosen = await p.evaluate(async at => {
    const { from, to } = (await import('ky/src/ctx.js')).app.view.state.selection
    return [from - at, to - at]
  }, spot.at)
  await p.keyboard.press('Delete')
  await w(600)
  out.erased = await p.evaluate(async () => (await import('ky/src/ctx.js')).app.view.state.doc.firstChild.textContent)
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
