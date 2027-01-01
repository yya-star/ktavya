// ביקורת הקוד, סעיף 3 – סגירת החלון מיד אחרי הקלדה, דרך המפעיל האמיתי (שרת מקומי), בחיבור גדול
// (יותר מ־64KB – מגבלת keepalive של הדפדפן, שבה נשלח יומן העריכות בסגירה). בודקים שהמילים האחרונות לא אבדו.
// לכל השהיה (0–600ms בין ההקלדה לסגירה): הפעלה 1 – פתיחת קובץ, הקלדה, סגירה ב־X ("לצאת בלי לשמור?" – יציאה מיד);
// הפעלה 2 – בלי קובץ, החיבור משוחזר מהטיוטה. "kept" = המילה שהוקלדה נמצאת בחיבור המשוחזר.
// usage: node v338s.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  opened = require('./opened.js'),
  fs = require('fs'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
let html = process.argv[2] || path.join(__dirname, '../../source/KtavYad.html')
const WIN = process.platform === 'win32',
  src = path.join(__dirname, '../../source/windows-exe-go'),
  tmp = fs.mkdtempSync(path.resolve('/tmp/ky338b-'))
for (const n of fs.readdirSync(src))
  if (/\.(go|mod|sum|png|ico)$/.test(n)) fs.copyFileSync(path.join(src, n), path.join(tmp, n))
fs.copyFileSync(html, path.join(tmp, 'KtavYad.html'))
const bin = path.join(tmp, WIN ? 'ktsrv.exe' : 'ktsrv')
try {
  execFileSync('go', ['build', '-o', bin, '.'], {
    cwd: tmp,
    stdio: 'pipe',
    env: { ...process.env, ...(WIN ? {} : { GOOS: 'linux', GOARCH: 'amd64' }), CGO_ENABLED: '0' }
  })
} catch (e) {
  console.log(JSON.stringify({ skip: 'go build failed' }))
  process.exit(0)
}
const w = ms => new Promise(r => setTimeout(r, ms))
const alive = pid => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
const para = i => ({
  type: 'paragraph',
  attrs: { id: 'p' + i },
  content: [
    {
      type: 'text',
      text:
        'פסקה ' +
        i +
        ' – המחבר כותב במחברת קטע ארוך לדוגמה כדי שהחיבור יהיה גדול מ־64 קילובייט ושיומן העריכות לא ייכנס לבקשת keepalive אחת.'
    }
  ]
})
async function trial(delay, rbu = true) {
  const home = path.resolve('/tmp/ky338s-' + delay + '-' + Date.now())
  fs.mkdirSync(home, { recursive: true })
  const PORT = 48100 + Math.floor(Math.random() * 200)
  const env = {
    ...process.env,
    KTAVYA_HOME_BASE: home,
    KTAVYA_PORT: String(PORT),
    KTAVYA_GRACE_MS: '1500',
    KTAVYA_FIRST_MS: '60000'
  }
  const start = args => {
    const p = spawn(bin, ['--serve-only', ...args], { env })
    let out = ''
    return new Promise((res, rej) => {
      p.stdout.on('data', d => {
        out += d
        const m = out.match(/KTAVYA_URL=(\S+)/)
        if (m) res({ p, url: m[1] })
      })
      p.on('exit', c => rej(Error('exit ' + c + ' ' + out)))
      setTimeout(() => rej(Error('timeout ' + out)), 8000)
    })
  }
  const docA = path.join(home, 'ספר גדול.ktav')
  fs.writeFileSync(
    docA,
    JSON.stringify({
      format: 'ktav-yad',
      version: 1,
      meta: { title: 'ספר גדול' },
      doc: { type: 'doc', content: Array.from({ length: 900 }, (_, i) => para(i)) }
    })
  )
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-component-update'],
    headless: true,
    userDataDir: home + '/chrome'
  })
  const r = { size: Math.round(fs.statSync(docA).size / 1024) + 'KB' }
  // הפעלה 1
  let s = await start([docA])
  let p = await b.newPage()
  p.on('dialog', d => d.accept().catch(() => {}))
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await opened(p, 5000)
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { TextSelection } = await import('prosemirror-state')
    const v = app.view
    v.focus()
    v.dispatch(v.state.tr.setSelection(TextSelection.atEnd(v.state.doc)))
  })
  await w(1500) // הטיוטה הקודמת נכתבה
  await p.keyboard.type(' מילה־אחרונה', { delay: 5 })
  if (delay) await w(delay)
  await p.close({ runBeforeUnload: rbu })
  for (let i = 0; i < 50 && alive(s.p.pid); i++) await w(200)
  r.exited1 = !alive(s.p.pid)
  // הפעלה 2: שחזור
  s = await start([])
  p = await b.newPage()
  p.on('dialog', d => d.accept().catch(() => {}))
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await opened(p, 5000)
  const st = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const t = app.tabs.find(t => t.meta.title === 'ספר גדול')
    if (!t) return { tab: false }
    const doc = t === app.tab ? app.view.state.doc : t.state.doc
    return { tab: true, kept: doc.textContent.includes('מילה־אחרונה'), dirty: !!t.dirty }
  })
  Object.assign(r, st)
  await p.close({ runBeforeUnload: false })
  for (let i = 0; i < 50 && alive(s.p.pid); i++) await w(200)
  await Promise.race([b.close(), w(8000)])
  try {
    fs.rmSync(home, { recursive: true, force: true })
  } catch {}
  return r
}
;(async () => {
  const out = {}
  for (const d of [0, 100, 300, 600]) out['close' + d + 'ms'] = await trial(d)
  // בלי חלון "לצאת בלי לשמור?" (כמו כיבוי Windows): רק pagehide – יומן העריכות ב־keepalive
  for (const d of [0, 300]) out['noPrompt' + d + 'ms'] = await trial(d, false)
  console.log(JSON.stringify(out, null, 1))
  try {
    fs.rmSync(tmp, { recursive: true, force: true })
  } catch {}
  process.exit(0)
})().catch(e => {
  console.error(e)
  process.exit(1)
})
