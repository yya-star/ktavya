// טבלאות ב"עמודי Word", מול המפעיל עצמו, כמו ב־Word: רווח בין תאים (tblCellSpacing) תופס מקום בין השורות, וכל תא בקווים משלו;
// ושורה בעלת גובה מזערי עוברת כולה לעמוד הבא כשאין מקום לגובה הזה עם הקווים שסביבו.
// usage: node v444tablefit.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky444t-')),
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
  out.places = await p.evaluate(async () => {
    const pages = (await import('ky/src/ctx.js')).app.wordPages.view
    await pages.settled()
    const [first, second, third, minimum] = await pages.engine.run(
        [
          [1, 0, 0, 0],
          [1, 1, 0, 0],
          [1, 2, 0, 0],
          [3, 0, 0, 0]
        ].map(path => ['caret', path, 0])
      ),
      step = (a, b) => Math.round((b[2] - a[2]) * 10) / 10
    // שורה של 20 נקודות, קו של נקודה מעליה ומתחתיה ושלוש נקודות רווח מכל צד
    return { rowSteps: [step(first, second), step(second, third)], spacedOn: third[0], minimumOn: minimum[0] }
  })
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
