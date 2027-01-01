// שינויים במעקב ב"עמודי Word", מול המפעיל עצמו: בכל תצוגה העמודים מראים את הנוסח הנכון, כל אות במסמך נמצאת במקומה בעמוד,
// והקלדה ומחיקה ליד פסקה שהסוף שלה נמחק מגיעות לעמודים.
// usage: node v430trackpages.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky430p-')),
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
  const file = path.join(root, 'מסמך.docx')
  fs.copyFileSync(path.join(__dirname, '../fixtures/wordmode/track.docx'), file)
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
  await p.click('[data-write=word]')
  out.drawn = await until(() => !!document.querySelector('.wp-sheet canvas'))
  // לכל אות במסמך: המקום בעמודים, ובחזרה. נבדק מול הטקסט שהמנוע מחזיק
  const places = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js'),
        { isShownOut } = await import('ky/src/editor/track/display.js'),
        v = app.wordPages.view
      await v.settled()
      const paras = new Map(v.places.pages.map(x => [x.path.join(), x.text]))
      let letters = 0
      const wrong = []
      app.view.state.doc.descendants((n, pos, parent) => {
        if (n.type.name === 'note' || (n.isBlock && !n.isTextblock && isShownOut(n))) return false
        if (!n.isText || isShownOut(n)) return
        for (let i = 0; i < n.text.length; i++) {
          const at = v.toPages(pos + i),
            there = at && paras.get(at.path.join())[at.off],
            back = at && v.toDocument(at)
          letters++
          if (there !== n.text[i] || back !== pos + i) wrong.push([n.text, i, there, back === pos + i])
        }
      })
      return { paragraphs: paras.size, letters, wrong: wrong.slice(0, 4), count: wrong.length }
    })
  const text = () =>
    p.evaluate(async () => {
      const v = (await import('ky/src/ctx.js')).app.wordPages.view
      await v.settled()
      return v.places.pages.map(x => x.text).join('|')
    })
  out.all = await places()
  out.text = await text()
  const display = name =>
    p.evaluate(async name => (await import('ky/src/commands.js')).runCommand('track_view_' + name), name)
  for (const name of ['final', 'original']) {
    await display(name)
    out[name] = await places()
    out[name + 'Text'] = await text()
  }
  await display('final')
  // לחיצה אחרי פסקה שהסוף שלה נמחק, והקלדה שם
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      { TextSelection } = await import('prosemirror-state')
    let at = 0
    app.view.state.doc.descendants((n, pos) => {
      if (n.isText && n.text.includes('מתחברת')) at = pos + n.text.indexOf('מתחברת')
    })
    app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, at)))
    app.view.focus()
  })
  await p.keyboard.type('אבג')
  await p.keyboard.press('Delete')
  await p.keyboard.press('Backspace')
  out.typed = (await text()).split('|')[1]
  out.typedPlaces = (await places()).count
  await display('all')
  out.typedAll = (await text()).split('|').slice(1, 3)
  out.typedAllPlaces = (await places()).count
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT })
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
