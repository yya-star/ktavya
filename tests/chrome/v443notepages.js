// הגדרות ההערות של מסמך Word ב"עמודי Word", מול המפעיל עצמו: צורת המספר, המספר הראשון, התחלה מחדש בכל עמוד,
// הערות מתחת לטקסט, וסימן משלה להערה מצוירים בעמודים, וחזרה להגדרה הקודמת מחזירה את אותו ציור.
// usage: node v443notepages.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky443n-')),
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
  KTAVYA_PORT: String(47940 + Math.floor(Math.random() * 15)),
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
  fs.copyFileSync(path.join(__dirname, '../fixtures/wordmode/notes4.docx'), file)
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
  // ההעדפות והעמודים מוכנים. lowest – השורה האחרונה בעמוד שיש בה דיו
  const look = () =>
    p.evaluate(async () => {
      const v = (await import('ky/src/ctx.js')).app.wordPages.view
      await v.settled()
      const pages = []
      for (let i = 0; i < 2; i++) {
        const [d] = await v.engine.run([['draw', i, 1]]),
          data = new Uint8Array(d.pixels)
        let at = data.length - 4
        while (at > 0 && data[at] > 200) at -= 4
        const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', d.pixels))].join()
        pages.push({ hash, lowest: Math.floor(at / 4 / d.width) })
      }
      return pages
    })
  const set = (role, change) =>
    p.evaluate(
      async (role, change) => {
        const { app } = await import('ky/src/ctx.js'),
          { noteSettings, setNoteSettings } = await import('ky/src/word/wordmode/noteSettings.js'),
          { editorHooks } = await import('ky/src/ctx/editor.js')
        setNoteSettings(app.meta, role, { ...noteSettings(app.meta, role), ...change })
        editorHooks.metaChanged()
      },
      role,
      change
    )
  const mark = sign =>
    p.evaluate(async sign => {
      const { app } = await import('ky/src/ctx.js'),
        { setNoteMark } = await import('ky/src/commands/notenumbers.js'),
        { allNotes } = await import('ky/src/editor/notes.js')
      setNoteMark(allNotes(app.view.state.doc)[1].id, sign)
    }, sign)
  const same = (a, b) => a.map((x, i) => x.hash === b[i].hash)
  const first = await look()
  // ההתחלה מחדש משנה רק את העמוד השני
  await set('foot', { restart: 'eachPage' })
  out.eachPage = same(first, await look())
  await set('foot', { restart: 'continuous', fmt: 'heb' })
  out.format = same(first, await look())
  await set('foot', { fmt: 'num', start: 7 })
  out.start = same(first, await look())
  await set('foot', { start: 1 })
  await set('end', { fmt: 'num' })
  out.endnotes = same(first, await look())
  await set('end', { fmt: 'roman' })
  out.restored = same(first, await look())
  await set('foot', { pos: 'beneathText' })
  out.beneath = (await look())[0].lowest < first[0].lowest
  await set('foot', { pos: 'pageBottom' })
  await mark('†')
  out.mark = same(first, await look())
  // הסימן הוא חלק מהציון, ולכן המקומות בטקסט שאחריו לא זזים
  out.places = await p.evaluate(async () => {
    const v = (await import('ky/src/ctx.js')).app.wordPages.view,
      [paras] = await v.engine.run([['paragraphs']])
    return paras.every(x => !x[1].includes('†'))
  })
  await mark('')
  out.numbered = same(first, await look())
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
