// מסמך שלא נשמר לקובץ נשאר "לא שמור" גם אחרי סגירה והפעלה מחדש (ולכן יש בקשת שמירה בסגירה).
// דרך המפעיל האמיתי (שרת מקומי), שתי הפעלות, סגירת חלון ב־X (beforeunload + pagehide).
// usage: node dirty313.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  opened = require('./opened.js'),
  fs = require('fs'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
let html = process.argv[2] || path.join(__dirname, '../../source/KtavYad.html')
const src = path.join(__dirname, '../../source/windows-exe-go'),
  tmp = fs.mkdtempSync('/tmp/ky313b-')
for (const n of fs.readdirSync(src))
  if (/\.(go|mod|sum|png|ico)$/.test(n)) fs.copyFileSync(path.join(src, n), path.join(tmp, n))
fs.copyFileSync(html, path.join(tmp, 'KtavYad.html'))
try {
  execFileSync('go', ['build', '-o', path.join(tmp, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv'), '.'], {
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
const bin = path.join(tmp, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv')
const w = ms => new Promise(r => setTimeout(r, ms))
const home = '/tmp/ky313-' + Date.now()
fs.mkdirSync(home, { recursive: true })
const PORT = 48000 + Math.floor(Math.random() * 20)
const env = {
  ...process.env,
  KTAVYA_HOME_BASE: home,
  KTAVYA_PORT: String(PORT),
  KTAVYA_GRACE_MS: '1500',
  KTAVYA_FIRST_MS: '60000'
}
function start(args) {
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
const alive = pid => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
;(async () => {
  const out = {}
  const docA = path.join(home, 'ספר א.ktav')
  fs.writeFileSync(
    docA,
    JSON.stringify({
      format: 'ktav-yad',
      version: 1,
      meta: { title: 'ספר א' },
      doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'טקסט מקורי' }] }] }
    })
  )
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-component-update'],
    headless: true,
    userDataDir: home + '/chrome'
  })
  const errs = []
  const state = async p =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      return app.tabs.map(t => ({ title: t.meta.title, dirty: !!t.dirty, file: !!t.handle }))
    })
  async function run(args, act) {
    const s = await start(args)
    const p = await b.newPage()
    p.on('dialog', d => d.accept().catch(() => {}))
    p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
    if (process.env.DBG) p.on('console', m => console.log('C', m.text().slice(0, 160)))
    await p.goto(s.url, { waitUntil: 'domcontentloaded' })
    await opened(p, 4000)
    const r = await act(p)
    await p.close({ runBeforeUnload: true })
    for (let i = 0; i < 40 && alive(s.p.pid); i++) await w(200)
    return { r, exited: !alive(s.p.pid) }
  }
  // הפעלה 1: פתיחת קובץ, הקלדה בלי שמירה, ומסמך חדש עם טקסט (בלי קובץ)
  const r1 = await run([docA], async p => {
    await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      app.view.focus()
    })
    await p.keyboard.type('שינוי ')
    await w(300)
    await p.evaluate(async () => {
      const F = await import('ky/src/io/fileops.js')
      const { newDocMeta } = await import('ky/src/doc/model.js')
      const { app } = await import('ky/src/ctx.js')
      F.addTab(F.makeTab(F.emptyDoc('חדש'), newDocMeta('חדש'), { atEnd: true }))
      app.view.focus()
    })
    await w(800)
    await p.keyboard.type('חדש ')
    await w(1800)
    return state(p)
  })
  out.run1 = r1
  // הפעלה 2: בלי קובץ – משחזרים. שני המסמכים צריכים להיות "לא שמורים"
  const r2 = await run([], async p => {
    const s = await state(p)
    // סגירת לשונית לא שמורה שואלת (askChoice) – בודקים שהחלון מופיע
    const asked = await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const F = await import('ky/src/io/fileops.js')
      const t = app.tabs.find(t => t.meta.title === 'ספר א')
      if (!t) return 'no tab'
      const pr = F.closeTab(t)
      await new Promise(r => setTimeout(r, 500))
      const dlg = [...document.querySelectorAll('.dlg,.dialog,[role=dialog]')].map(d => d.textContent).join(' ')
      document.querySelectorAll('.dlg button,.dialog button,[role=dialog] button').forEach(b => {
        if (/ביטול/.test(b.textContent)) b.click()
      })
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      return /לשמור/.test(dlg)
    })
    await w(500)
    // שמירה אוטומטית לקובץ לא כותבת שינויים ששוחזרו מההפעלה הקודמת (זה היה הבאג: אחרי 5 דקות הם נכתבו לקובץ בשקט)
    const auto1 = await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const F = await import('ky/src/io/fileops.js')
      await F.autoSaveAll()
      const t = app.tabs.find(t => t.meta.title === 'ספר א')
      return { dirty: !!t.dirty, restored: !!t.restoredDirty }
    })
    const fileAfterAuto1 = fs.readFileSync(docA, 'utf8').includes('שינוי')
    // עריכה בהפעלה הזאת – מעכשיו השמירה האוטומטית כן שומרת
    await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const F = await import('ky/src/io/fileops.js')
      const t = app.tabs.find(t => t.meta.title === 'ספר א')
      F.switchTab(t)
      app.view.focus()
    })
    await p.keyboard.type('עוד ')
    await w(300)
    const auto2 = await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const F = await import('ky/src/io/fileops.js')
      await F.autoSaveAll()
      await new Promise(r => setTimeout(r, 800))
      const t = app.tabs.find(t => t.meta.title === 'ספר א')
      return { dirty: !!t.dirty }
    })
    const fileAfterAuto2 = fs.readFileSync(docA, 'utf8').includes('עוד')
    const toast = await p.evaluate(() =>
      [...document.querySelectorAll('.toast, .alert-bar .ab-msg')].map(t => t.textContent).join(' | ')
    )
    return { s, asked, auto1, fileAfterAuto1, auto2, fileAfterAuto2, toast }
  })
  out.run2 = r2
  const A = x => x.find(t => t.title === 'ספר א')
  out.check = {
    run1dirty: !!A(r1.r)?.dirty,
    run2dirty: !!A(r2.r.s)?.dirty,
    run2asked: r2.r.asked === true,
    newDocDirty2: r2.r.s.some(t => t.title === 'חדש' && t.dirty),
    autoSkipsRestored: r2.r.auto1.dirty && r2.r.auto1.restored && !r2.r.fileAfterAuto1,
    autoAfterEdit: !r2.r.auto2.dirty && r2.r.fileAfterAuto2,
    toldUser: /מההפעלה הקודמת/.test(r2.r.toast)
  }
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  if (Object.values(out.check).includes(false) || errs.length) process.exitCode = 1
  await b.close()
})().catch(e => {
  console.error(e)
  process.exit(1)
})
