// נפילה באמצע הקלדה רצופה, דרך המפעיל האמיתי: הדפדפן והמפעיל נעצרים בבת אחת, בלי סגירה מסודרת.
// בהפעלה הבאה החיבור משוחזר, ומה שאבד הוא לכל היותר מה שנכתב מאז הטיוטה האחרונה (כאן: חמש שניות). חיבור חדש בלי קובץ וחיבור מקובץ.
// usage: node v387crash.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
let html = process.argv[2] || path.join(__dirname, '../../source/KtavYad.html')
const WIN = process.platform === 'win32',
  src = path.join(__dirname, '../../source/windows-exe-go'),
  tmp = fs.mkdtempSync(path.resolve('/tmp/ky387b-'))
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
const GAP = 200, // בין הקשה להקשה
  COUNT = 60
async function trial(withFile) {
  const home = fs.mkdtempSync(path.resolve('/tmp/ky387-'))
  const PORT = 48300 + Math.floor(Math.random() * 200)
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
  const open = n =>
    puppeteer.launch({
      executablePath: process.env.CHROME || '/usr/bin/google-chrome',
      args: ['--no-sandbox', '--disable-component-update'],
      headless: true,
      userDataDir: home + '/chrome' + n
    })
  const file = path.join(home, 'ספר.ktav')
  if (withFile)
    fs.writeFileSync(
      file,
      JSON.stringify({
        format: 'ktav-yad',
        version: 1,
        meta: { title: 'ספר' },
        doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'פתיחה' }] }] }
      })
    )
  let s = await start(withFile ? [file] : []),
    b = await open(1),
    p = await b.newPage()
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await w(4000)
  await p.evaluate(async withFile => {
    const { app } = await import('ky/src/ctx.js')
    // זמן קצר במקום עשר דקות; מה שאבד נמדד מול הזמן שנקבע
    const F = await import('ky/src/io/fileops.js')
    F.draftTiming.minute = 350
    if (!withFile) await app.file.newDoc('plain')
    app.view.focus()
  }, withFile)
  await w(800)
  const type = n =>
    p.evaluate(async n => {
      const { app } = await import('ky/src/ctx.js')
      const v = app.view
      v.dispatch(v.state.tr.insertText('מילה' + n + '. ', v.state.doc.content.size - 1))
    }, n)
  for (let n = 0; n < COUNT; n++) {
    await type(n)
    await w(GAP)
  }
  const dead = new Promise(r => b.process().once('exit', r))
  s.p.removeAllListeners('exit')
  b.process().kill('SIGKILL')
  s.p.kill('SIGKILL')
  await Promise.race([dead, w(5000)])
  await w(500)
  // הפעלה חדשה, עם פרופיל דפדפן נקי: רק מה שנשמר במפעיל
  s = await start([])
  b = await open(2)
  p = await b.newPage()
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await w(4000)
  const last = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { store } = await import('ky/src/io/storage.js')
    const texts = (await store.allDrafts()).map(d => d.json)
    const max = t => Math.max(-1, ...[...t.matchAll(/מילה(\d+)\./g)].map(m => +m[1]))
    return {
      draft: Math.max(-1, ...texts.map(max)),
      tab: Math.max(...app.tabs.map(t => max(JSON.stringify((t === app.tab ? app.view.state : t.state).doc))))
    }
  })
  s.p.removeAllListeners('exit')
  await Promise.race([b.close(), w(5000)])
  s.p.kill()
  await w(300)
  try {
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 3 })
  } catch {}
  if (process.env.DETAIL) console.error(withFile, last)
  const lost = n => (COUNT - 1 - n) * GAP
  return { restored: last.tab === last.draft && last.tab >= 0, within5s: lost(last.tab) <= 5000 }
}
;(async () => {
  console.log(JSON.stringify({ newDoc: await trial(false), fromFile: await trial(true) }, null, 1))
  try {
    fs.rmSync(tmp, { recursive: true, force: true })
  } catch {}
})()
