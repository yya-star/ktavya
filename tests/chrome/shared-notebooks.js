// המפעיל עצמו, תיקייה של מחברת ודפדפן, לבדיקות של המחברות (v422notebooks, v423notebookmoves, v424notebooktrash). דרוש go.
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky422-')),
  home = path.join(root, 'home'),
  book = path.join(root, 'שיעורים'),
  build = path.join(root, 'build'),
  picked = path.join(root, 'picked.txt'),
  trash = path.join(root, 'סל'),
  bin = path.join(build, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv')
for (const d of [home, trash, build, path.join(book, 'ברכות'), path.join(book, 'שבת')])
  fs.mkdirSync(d, { recursive: true })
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
  KTAVYA_TEST_PICK: picked,
  KTAVYA_TEST_BIN: trash, // מחוץ ל־Windows
  KTAVYA_PORT: String(47980 + Math.floor(Math.random() * 20)),
  KTAVYA_GRACE_MS: '15000',
  KTAVYA_FIRST_MS: '60000'
}
const write = (dir, name, text) => {
  const file = path.join(dir, name + '.ktav')
  const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }
  fs.writeFileSync(
    file,
    JSON.stringify({ format: 'ktav-yad', version: 1, docId: 'd-' + name, meta: { title: name }, doc })
  )
  return file
}
/** בדיקות ה־Go של המחברות. ב־Windows הן עובדות מול סל המיחזור האמיתי @returns {boolean} */
function goTests() {
  const args = ['test', '-count=1', '-v', '-run', 'Notebook|MoveNew|Recycle|RemoveEmpty', '.'],
    log = execFileSync('go', args, { cwd: build, stdio: 'pipe', encoding: 'utf8' })
  return (log.match(/^--- PASS/gm) || []).length === (process.platform === 'win32' ? 12 : 10)
}
/** הדפדפן מול המפעיל, אחרי שמסך הפתיחה נסגר */
async function start() {
  const launcher = spawn(bin, ['--serve-only'], { env })
  const url = await new Promise((res, rej) => {
    let text = ''
    launcher.stdout.on('data', d => {
      const m = (text += d).match(/KTAVYA_URL=(\S+)/)
      if (m) res(m[1])
    })
    launcher.on('exit', c => rej(Error('exit ' + c)))
  })
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-component-update'],
    headless: true,
    defaultViewport: { width: 1300, height: 800 },
    userDataDir: path.join(root, 'chrome')
  })
  const p = (await browser.pages())[0],
    errs = []
  p.on('dialog', d => d.accept().catch(() => {})) // אישור היציאה בטעינה מחדש
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  const until = (f, ...a) => p.waitForFunction(f, { timeout: 15000, polling: 50 }, ...a)
  const shot = async name => process.env.SHOTS && p.screenshot({ path: path.join(process.env.SHOTS, name + '.png') })
  const rows = () => p.$$eval('.nb-row .nb-t', list => list.map(x => x.textContent))
  const press = text =>
    p.evaluate(t => {
      const hit = [...document.querySelectorAll('.nb-strip button, .ol-notebook button, .menu .mi')].find(b =>
        b.textContent.includes(t)
      )
      if (!hit) throw Error('אין ' + t)
      hit.click()
    }, text)
  const title = t => until(x => window.app.tab?.meta.title === x, t)
  await p.goto(url, { waitUntil: 'load' })
  await p.waitForSelector('.ProseMirror')
  await until(async () => (window.app = (await import('ky/src/ctx.js')).app).tab)
  await until(() => {
    const plain = [...document.querySelectorAll('button')].find(b => /מסמך רגיל/.test(b.textContent))
    plain?.click()
    return !!plain
  })
  // מה שנראה בחלונית כשבדיקה נתקעה, כי בשרת אין דרך אחרת לדעת
  const stuck = () =>
    p.evaluate(() => ({
      toasts: [...document.querySelectorAll('.toast')].map(x => x.textContent),
      rows: [...document.querySelectorAll('.nb-row')].map(x => x.textContent),
      dirty: window.app.tab?.dirty
    }))
  const close = async () => {
    await browser.close().catch(() => {})
    launcher.kill()
    setTimeout(() => {
      try {
        fs.rmSync(root, { recursive: true, force: true })
      } catch {} // ב־Windows המפעיל עוד יכול להחזיק את התיקייה
      process.exit(0)
    }, 300)
  }
  return { p, errs, until, shot, rows, press, title, stuck, close }
}
module.exports = { goTests, fs, path, root, book, picked, trash, write, start }
