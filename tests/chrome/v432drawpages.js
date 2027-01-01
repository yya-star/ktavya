// ציורים ב"עמודי Word", מול המפעיל עצמו: לחיצה בוחרת, גרירה מזיזה, ידית משנה גודל, הרשימה קובעת גלישה, וביטול מחזיר.
// usage: node v432drawpages.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky432d-')),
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
  fs.copyFileSync(path.join(__dirname, '../fixtures/wordmode/draw.docx'), file)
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
  /** הציורים לפי הסדר: המקום על המסך, והמקום מהמנוע בנקודות */
  const objects = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js'),
        v = app.wordPages.view,
        found = []
      await v.settled()
      const list = []
      app.view.state.doc.descendants((n, pos) => {
        if (/^(word_object|image|inline_image)$/.test(n.type.name)) list.push([pos, n])
      })
      const box = v.sheets.getBoundingClientRect()
      for (const [pos, n] of list) {
        const spot = v.objectSpot(pos),
          [hit] = spot ? await v.engine.run([['objectAt', spot.path, spot.off, 0]]) : [null]
        if (!hit) {
          found.push(null)
          continue
        }
        const [x, y, w, h] = hit.rect
        found.push({
          back: v.objectAt(hit) === pos,
          x: box.left + v.left(hit.page) + x * v.scale,
          y: box.top + v.pages[hit.page].top + y * v.scale,
          w: w * v.scale,
          h: h * v.scale,
          scale: v.scale,
          rect: hit.rect.map(Math.round),
          floating: hit.floating,
          place: n.attrs.place
        })
      }
      return found
    })
  const frame = () => until(() => !!document.querySelector('.op-layer .wp-object'))
  const chosen = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      await new Promise(r => setTimeout(r, 200))
      return [
        app.view.state.selection.node?.type.name || '',
        document.querySelector('.wp-wrap')?.value ?? null,
        document.querySelectorAll('.op-layer .wp-object').length
      ]
    })
  const drag = async (from, to) => {
    await p.mouse.move(...from)
    await p.mouse.down()
    await w(200)
    await p.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2)
    await p.mouse.move(...to)
    await p.mouse.up()
    await w(200)
  }
  const first = await objects()
  // המקום לרוחב של ציור בשורה תלוי ברוחב הטקסט שלפניו, והוא שונה בין גופנים
  const shape = x => (x.floating ? x.rect : ['in line', ...x.rect.slice(1)])
  out.rects = first.map(x => x && [x.back, x.floating, ...shape(x)])
  // תיבה: לחיצה בתוכה בוחרת, וגרירה מזיזה 30 נקודות ימינה ו־20 למטה
  const [box] = first
  await drag(
    [box.x + box.w / 2, box.y + box.h / 2],
    [box.x + box.w / 2 + 30 * box.scale, box.y + box.h / 2 + 20 * box.scale]
  )
  await frame()
  out.chosen = await chosen()
  const [moved] = await objects()
  out.moved = [moved.rect[0] - box.rect[0], moved.rect[1] - box.rect[1], moved.rect[2], moved.rect[3]]
  // תמונה בשורה: אינה נגררת, ויוצאת מהשורה דרך הרשימה בלי לזוז
  const mid = o => [o.x + o.w / 2, o.y + o.h / 2],
    [, pic] = await objects()
  await p.mouse.click(...mid(pic))
  await frame()
  out.inline = await chosen()
  await p.select('.wp-wrap', 'front')
  await w(300)
  const [, free] = await objects()
  out.freed = [free.floating, free.rect[0] - pic.rect[0], Math.abs(free.rect[1] - pic.rect[1]) < 40]
  // ידית בפינה: היחס נשמר
  const [, , last] = await objects()
  await p.mouse.click(...mid(last))
  await frame()
  out.third = await chosen()
  const [, , now] = await objects(),
    corner = await p.evaluate(() => {
      const r = document.querySelector('.wp-object .ih-se').getBoundingClientRect()
      return [r.left + r.width / 2, r.top + r.height / 2]
    })
  await drag(corner, [corner[0] + 40 * now.scale, corner[1]])
  const [, , wide] = await objects()
  out.sized = [now.rect, wide.rect].map(r => r.slice(2))
  // לחיצה בטקסט מסירה את הבחירה, וביטול מחזיר את כל מה שנעשה
  const text = await p.evaluate(() => {
    const r = document.querySelector('.wp-sheet').getBoundingClientRect()
    return [r.right - 110 * (r.width / 595), r.top + 78 * (r.width / 595)]
  })
  await p.mouse.click(...text)
  await w(300)
  out.left = await chosen()
  for (let i = 0; i < 3; i++) await p.evaluate(async () => (await import('ky/src/commands.js')).runCommand('undo'))
  const restored = await objects()
  out.undone = restored.map(x => [shape(x).join(), x.place])
  out.same = restored.every((x, i) => x.rect.join() === first[i].rect.join())
  // לחיצה כפולה בתיבה פותחת את הטקסט שלה
  const [again] = await objects()
  await p.mouse.click(...mid(again), { count: 2 })
  await until(() => !!document.querySelector('.box-runs input'))
  out.text = await p.evaluate(() => document.querySelector('.box-runs input')?.value)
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
