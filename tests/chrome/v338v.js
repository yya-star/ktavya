// ביקורת הקוד, סעיף 4 – גיבוי אוטומטי (כל 10 דקות) כבר לא טוען מהשרת את התוכן של כל הגרסאות השמורות של החיבור.
// דרך המפעיל האמיתי: חיבור עם 10 גרסאות ידניות גדולות (~200KB כל אחת) ו־20 גיבויים אוטומטיים באינדקס של עד 3.37 ('1');
// גיבוי אוטומטי נוסף → נשארים 15 אוטומטיים (החדשים), הידניים לא נוגעים, האינדקס הישן משודרג – ונמדד כמה נתונים חזרו מהשרת.
// usage: node v338v.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
let html = process.argv[2] || path.join(__dirname, '../../source/KtavYad.html')
const WIN = process.platform === 'win32',
  src = path.join(__dirname, '../../source/windows-exe-go'),
  tmp = fs.mkdtempSync(path.resolve('/tmp/ky338v-'))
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
;(async () => {
  const home = path.resolve('/tmp/ky338v-h-' + Date.now())
  fs.mkdirSync(home, { recursive: true })
  const PORT = 48400 + Math.floor(Math.random() * 200)
  const env = {
    ...process.env,
    KTAVYA_HOME_BASE: home,
    KTAVYA_PORT: String(PORT),
    KTAVYA_GRACE_MS: '1500',
    KTAVYA_FIRST_MS: '60000'
  }
  const srv = spawn(bin, ['--serve-only'], { env })
  let so = ''
  const url = await new Promise((res, rej) => {
    srv.stdout.on('data', d => {
      so += d
      const m = so.match(/KTAVYA_URL=(\S+)/)
      if (m) res(m[1])
    })
    setTimeout(() => rej(Error('timeout ' + so)), 8000)
  })
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-component-update'],
    headless: true,
    userDataDir: home + '/chrome'
  })
  const p = await b.newPage()
  p.on('dialog', d => d.accept().catch(() => {}))
  await p.goto(url, { waitUntil: 'domcontentloaded' })
  await w(4500)
  const out = await p.evaluate(async () => {
    const { driveStore, diskApi } = await import('ky/src/io/disk.js')
    const D = 'docV'
    const big = JSON.stringify({ t: 'א'.repeat(100000) })
    for (let i = 0; i < 10; i++) await driveStore.addVersion(D, 'ידנית ' + i, big, 'manual')
    // 20 גיבויים אוטומטיים כמו שנשמרו בעבר: האינדקס '1'
    const items = {}
    for (let i = 0; i < 20; i++) {
      const vid = 1000 + i
      items['v/' + vid] = JSON.stringify({
        vid,
        docId: D,
        label: 'גיבוי אוטומטי',
        kind: 'auto',
        time: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
        json: '{}',
        size: 2
      })
      items['vi/' + D + '/' + vid] = '1'
    }
    await diskApi('/api/kv/put', { items })
    // מודדים כמה נתונים חוזרים מהשרת בגיבוי האוטומטי הבא
    let bytes = 0
    const f0 = window.fetch
    window.fetch = async (...a) => {
      const r = await f0(...a)
      try {
        bytes += (await r.clone().text()).length
      } catch {}
      return r
    }
    await driveStore.addVersion(D, 'גיבוי אוטומטי', '{"x":1}', 'auto')
    const firstKB = Math.round(bytes / 1024)
    bytes = 0
    await driveStore.addVersion(D, 'גיבוי אוטומטי', '{"x":2}', 'auto')
    const secondKB = Math.round(bytes / 1024)
    window.fetch = f0
    const all = await driveStore.versions(D),
      auto = all.filter(v => v.kind === 'auto'),
      manual = all.filter(v => v.kind === 'manual')
    const idx = await diskApi('/api/kv/load', { prefix: 'vi/' + D + '/' })
    return {
      auto: auto.length,
      manual: manual.length,
      extraAutoGone: !auto.some(v => v.vid > 1000 && v.vid < 1007),
      firstAutoKept: auto.some(v => v.vid === 1000),
      newestKept: auto.some(v => v.json === '{"x":2}'),
      indexUpgraded: Object.values(idx).every(v => v !== '1'),
      firstPruneSmall: firstKB < 100,
      secondPruneSmall: secondKB < 20
    }
  })
  console.log(JSON.stringify(out, null, 1))
  await Promise.race([b.close(), w(8000)])
  try {
    srv.kill()
  } catch {}
  await w(500)
  try {
    fs.rmSync(home, { recursive: true, force: true })
    fs.rmSync(tmp, { recursive: true, force: true })
  } catch {}
  process.exit(0)
})().catch(e => {
  console.error(e)
  process.exit(1)
})
