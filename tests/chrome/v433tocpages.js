// תוכן עניינים במסמך Word, מול המפעיל עצמו (tests/fixtures/wordmode/make_toc.py): עדכון, הסרה, הוספה ואפשרויות, עם מספרי
// העמודים של המנוע: עמודים באותיות במקטע הראשון, ובמספרים מ־1 בשני. usage: node v433tocpages.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky433t-')),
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
  KTAVYA_PORT: String(47960 + Math.floor(Math.random() * 15)),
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
  fs.copyFileSync(path.join(__dirname, '../fixtures/wordmode/toc.docx'), file)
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
  const run = id => p.evaluate(async id => (await import('ky/src/commands.js')).runCommand(id), id)
  /** השורות של תוכן העניינים, והקוד של השדה */
  const toc = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js'),
        { findTocs } = await import('ky/src/word/wordmode/tocRows.js'),
        { doc } = app.view.state,
        [field] = findTocs(doc, app.tab.wordPkg),
        rows = []
      if (!field) return null
      doc.nodesBetween(field.from, field.to, n => {
        if (n.isTextblock) rows.push(n.textContent)
        return !n.isTextblock
      })
      return [field.instr.trim(), ...rows]
    })
  const changes = async act => {
    const before = JSON.stringify(await toc())
    await act()
    for (let i = 0; i < 100 && JSON.stringify(await toc()) === before; i++) await w(100)
    return toc()
  }
  out.old = await toc()
  out.updated = await changes(() => run('toc_update'))
  // מה שכתוב על העמודים הוא מה שכתוב במסמך
  out.pages = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      v = app.wordPages.view
    await v.settled()
    const [all] = await v.engine.run([['paragraphs']])
    return [all.length > 8, v.pages.length]
  })
  out.undone = await changes(() => run('undo'))
  out.removed = await changes(() => run('toc_remove'))
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      { TextSelection } = await import('prosemirror-state'),
      { state } = app.view
    let at = 0
    state.doc.descendants((n, pos) => {
      if (n.textContent === 'הקדמה') at = pos + 1
    })
    app.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, at)))
  })
  out.added = await changes(() => run('toc'))
  out.title = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      texts = app.view.state.doc.children.map(n => n.textContent)
    return texts.slice(0, 3)
  })
  // האפשרויות: עד רמה 1, ומקפים במקום נקודות
  await run('toc_options')
  await p.waitForSelector('.ref-dialog select')
  out.options = await p.evaluate(() => {
    const [depth, leader] = document.querySelectorAll('.ref-dialog select')
    const was = [depth.value, leader.value, document.querySelector('.ref-dialog input').checked]
    depth.value = '1'
    depth.dispatchEvent(new Event('change'))
    leader.value = 'hyphen'
    leader.dispatchEvent(new Event('change'))
    return was
  })
  out.chosen = await changes(() =>
    p.evaluate(() => [...document.querySelectorAll('.ref-dialog button')].find(b => b.textContent === 'עדכון').click())
  )
  out.saved = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      { writeWordDocx } = await import('ky/src/word/wordmode.js'),
      { zipParts } = await import('ky/src/io/docx/parts.js'),
      { bytes } = await writeWordDocx(app.view.state.doc, app.tab.meta, app.tab.wordPkg),
      xml = new TextDecoder().decode(await zipParts(bytes.slice().buffer)('word/document.xml', true)),
      count = re => (xml.match(re) || []).length,
      marks = [...xml.matchAll(/<w:bookmarkStart\b[^>]*w:name="([^"]*)"/g)].map(m => m[1]),
      refs = [...xml.matchAll(/ PAGEREF (\S+)/g)].map(m => m[1])
    return {
      fields: [count(/"begin"/g), count(/"separate"/g), count(/"end"/g)],
      hyphens: count(/w:leader="hyphen"/g),
      found: refs.length && refs.every(r => marks.includes(r)),
      valid: !new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror')
    }
  })
  // מקטע שנוסף כאן, במספור משלו: מספר העמוד בתוכן העניינים כתוב בצורה שלו
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      { TextSelection } = await import('prosemirror-state'),
      { runCommand } = await import('ky/src/commands.js'),
      { setWordNumbers } = await import('ky/src/commands/wordsections.js'),
      { state } = app.view
    let at = 0
    state.doc.descendants((n, pos) => {
      if (n.isTextblock && n.textContent === 'פרק שני') at = pos + 1
    })
    app.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, at)))
    runCommand('section_next')
    setWordNumbers({ fmt: 'lowerRoman', start: 5 })
  })
  out.section = await changes(() => run('toc_update'))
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
