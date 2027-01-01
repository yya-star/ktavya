// לחיצה כפולה בשוליים של "עמודי Word", מול המפעיל עצמו: החלון של הכותרת נפתח, ומה שנכתב בו מצויר בעמודים.
// usage: node v431headpages.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky431h-')),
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
  KTAVYA_PORT: String(47960 + Math.floor(Math.random() * 15)),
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
  fs.copyFileSync(path.join(__dirname, '../fixtures/wordmode/heads.docx'), file)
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
  /** טביעת אצבע של השוליים בעמוד הראשון, כפי שצוירו */
  const margin = where =>
    p.evaluate(async where => {
      await (await import('ky/src/ctx.js')).app.wordPages.view.settled()
      const c = document.querySelector('.wp-sheet canvas'),
        h = Math.round(c.height / 9),
        { data } = c.getContext('2d').getImageData(0, where === 'top' ? 0 : c.height - h, c.width, h)
      let ink = 0
      for (let i = 0; i < data.length; i += 4) if (data[i] < 220) ink++
      return ink
    }, where)
  const twice = async where => {
    const at = await p.evaluate(async where => {
      const sheet = document.querySelector('.wp-sheet')
      sheet.scrollIntoView({ block: where === 'top' ? 'start' : 'end' })
      await new Promise(r => setTimeout(r, 300))
      const r = sheet.getBoundingClientRect()
      return [r.left + r.width / 2, where === 'top' ? r.top + 50 : r.bottom - 50]
    }, where)
    await p.mouse.click(at[0], at[1], { count: 2 })
    await until(() => document.activeElement?.matches('.wh-page .ProseMirror'))
    return p.evaluate(() => document.querySelector('.wh-top select')?.selectedOptions[0].textContent)
  }
  const accept = () =>
    p.evaluate(() => [...document.querySelectorAll('.dlg button')].find(x => x.textContent.trim() === 'אישור').click())
  for (const where of ['top', 'bottom']) {
    const before = await margin(where)
    out[where] = [await twice(where)]
    await p.keyboard.type(' תוספת ארוכה לכותרת')
    await accept()
    let after = before
    for (let i = 0; i < 50 && after <= before * 1.2; i++) {
      await w(100)
      after = await margin(where)
    }
    out[where].push(before > 0, after > before * 1.2)
  }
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
