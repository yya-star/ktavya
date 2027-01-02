// נוסחאות ב"עמודי Word", מול המפעיל עצמו, כמו ב־Word: אותיות של מילה בעברית נקראות מימין לשמאל,
// שתי מילים עומדות משמאל לימין, ונוסחה ארוכה נשברת ולא יוצאת מהשוליים.
// usage: node v452formulawords.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky452w-')),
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
  fs.copyFileSync(path.join(__dirname, '../fixtures/wordmode/formula-words.docx'), file)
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
  await p.evaluate(async () => (await import('ky/src/ctx.js')).app.wordPages.view.settled())
  await w(500)
  // השורות נמצאות לפי הדיו עצמו, כי הנוסחה היא אות אחת ואין בתוכה מקום לסמן. ה־ל' היא הגבוהה
  // בין האותיות, והשורה העליונה של הדיו מראה באיזה צד היא עומדת
  Object.assign(
    out,
    await p.evaluate(() => {
      const c = document.querySelector('.wp-sheet canvas'),
        { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height),
        edge = Math.round(c.width / 50),
        ink = y => {
          const at = []
          for (let x = edge; x < c.width - edge; x++) {
            const i = (y * c.width + x) * 4
            if (data[i + 3] > 128 && data[i] + data[i + 1] + data[i + 2] < 300) at.push(x)
          }
          return at
        },
        lines = []
      let line = null
      for (let y = edge; y < c.height - edge; y++) {
        const at = ink(y)
        if (!at.length) line = null
        else {
          if (!line) lines.push((line = { tall: at[0], left: at[0], right: at[0] }))
          line.left = Math.min(line.left, at[0])
          line.right = Math.max(line.right, at.at(-1))
        }
      }
      const side = l => (l.tall < (l.left + l.right) / 2 ? 'left' : 'right'),
        margin = (c.width * 1440) / 11906,
        long = lines.slice(2)
      return {
        word: side(lines[0]),
        words: side(lines[1]),
        broken: long.length > 1,
        inside: long.every(l => l.left >= margin - 3 && l.right <= c.width - margin + 3)
      }
    })
  )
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
