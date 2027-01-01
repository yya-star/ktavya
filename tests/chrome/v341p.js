// הדפסה דרך PDF במפעיל, מקצה לקצה: הדפסה ← PDF מ־Edge נסתר ← תצוגה מקדימה בתוך כתביא עם "הדפסה" ו"שמירה כ־PDF".
// usage: node v341p.js <KtavYad.html>  (בונה את המפעיל בתיקייה זמנית; דרוש go). ב־Linux: KTAVYA_PDF_BROWSER=<chrome>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const html = process.argv[2] || path.join(__dirname, '../../source/KtavYad.html')
const src = path.join(__dirname, '../../source/windows-exe-go'),
  tmp = fs.mkdtempSync('/tmp/ky341p-'),
  exe = path.join(tmp, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv')
for (const n of fs.readdirSync(src))
  if (/\.(go|mod|sum|png|ico)$/.test(n) && !n.endsWith('_test.go'))
    fs.copyFileSync(path.join(src, n), path.join(tmp, n))
fs.copyFileSync(html, path.join(tmp, 'KtavYad.html'))
try {
  execFileSync('go', ['build', '-o', exe, '.'], {
    cwd: tmp,
    stdio: 'pipe',
    env: {
      ...process.env,
      ...(process.platform === 'win32' ? {} : { GOOS: 'linux', GOARCH: 'amd64' }),
      CGO_ENABLED: '0'
    }
  })
} catch (e) {
  console.log(JSON.stringify({ skip: 'go build failed' }))
  process.exit(0)
}
const w = ms => new Promise(r => setTimeout(r, ms))
const home = path.resolve('/tmp/ky341p-h' + Date.now())
fs.mkdirSync(home, { recursive: true })
const PORT = 47930 + Math.floor(Math.random() * 20)
const env = {
  ...process.env,
  KTAVYA_HOME_BASE: home,
  KTAVYA_PORT: String(PORT),
  KTAVYA_GRACE_MS: '3000',
  KTAVYA_FIRST_MS: '60000',
  KTAVYA_PDF_BROWSER: process.env.KTAVYA_PDF_BROWSER || process.env.CHROME || ''
}
;(async () => {
  const sp = spawn(exe, ['--serve-only'], { env })
  let so = ''
  const url = await new Promise((res, rej) => {
    sp.stdout.on('data', d => {
      so += d
      const m = so.match(/KTAVYA_URL=(\S+)/)
      if (m) res(m[1])
    })
    setTimeout(() => rej(Error('timeout ' + so)), 8000)
  })
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox'],
    headless: true,
    userDataDir: home + '/chrome'
  })
  const p = (await b.pages())[0]
  const errs = []
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  await p.goto(url, { waitUntil: 'domcontentloaded' })
  await w(4000)
  const out = await p.evaluate(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms))
    const { app } = await import('ky/src/ctx.js')
    const F = await import('ky/src/io/fileops.js')
    const { example } = await import('ky/src/doc/examples.js')
    const e = example('writing')
    F.addTab(F.makeTab(e.doc, e.meta))
    await w(1500)
    app.ui.setView('pages')
    await w(2500)
    const o = { disk: app.disk.on }
    app.prefs.printVia = 'pdf' // ברירת המחדל – חלון הדפדפן (v391p)
    // התצוגה המקדימה לא נחסמת בהגדרות האבטחה (בעבר frame-src 'none' בדף – ה־PDF לא הוצג)
    const blocked = []
    document.addEventListener('securitypolicyviolation', e => blocked.push(e.violatedDirective))
    app.ui.printBook()
    let f = null
    // המפעיל נותן לדפדפן הנסתר עד 90 שניות (windows-exe-go/pdf.go), ובשרת עמוס ההפעלה הראשונה שלו ארוכה
    for (let i = 0; i < 380 && !(f = document.querySelector('.pdf-preview iframe.pdf-frame[src]')); i++) await w(250)
    o.preview = !!f
    if (!f) return o
    o.buttons = [...document.querySelectorAll('.pdf-preview .dlg-foot button')].map(b => b.textContent)
    o.blobSrc = f.getAttribute('src').startsWith('blob:') // לא קישור ישיר ל־PDF (תוכנות הורדה תופסות אותו)
    const r = await fetch(f.dataset.pdf)
    const buf = new Uint8Array(await r.arrayBuffer())
    const txt = new TextDecoder('latin1').decode(buf)
    o.type = r.headers.get('content-type')
    o.isPdf = txt.startsWith('%PDF')
    o.pdfPages = (txt.match(/\/Type\s*\/Page[^s]/g) || []).length
    o.bookPages = +(document.querySelector('.status .st-pages').textContent.match(/(\d+)(?: עמודים)?$/) || [])[1]
    o.samePages = o.pdfPages > 0 && o.pdfPages === o.bookPages
    await w(1500)
    o.notBlocked = !blocked.some(d => /frame|object/.test(d))
    document.querySelector('.pdf-preview .dlg-x')?.click()
    await w(200)
    o.closed = !document.querySelector('.pdf-preview')
    return o
  })
  out.errors = errs
  if (process.env.DBG) console.error('pages', out.pdfPages, out.bookPages)
  delete out.bookPages
  delete out.pdfPages
  console.log(JSON.stringify(out, null, 1))
  await b.close()
  sp.kill()
})().catch(e => {
  console.error(e)
  process.exit(1)
})
