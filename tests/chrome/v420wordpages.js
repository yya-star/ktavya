// "Word" בצורות הכתיבה, מול המפעיל עצמו: אפשרית רק במסמך Word, ובחיבור רושם אפורה ומסבירה למה, כתיבה ומחיקה מגיעות לעמודים,
// הקובץ שנשמר לא משתנה במעבר, הזום, מעבר לחיבור אחר, וחזרה לדפים הרגילים כשהמנוע נופל.
// usage: node v420wordpages.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky420w-')),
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
  KTAVYA_PORT: String(47980 + Math.floor(Math.random() * 15)),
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
  fs.copyFileSync(path.join(__dirname, '../shared/notes-foreign.docx'), file)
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
  const button = () =>
    p.evaluate(() => {
      const b = document.querySelector('[data-write=word]')
      return b.getClientRects().length > 0 && b.getAttribute('aria-disabled') !== 'true'
    })
  out.offered = await button()
  out.offByDefault = !(await p.$('.wp-pane'))
  // מה שנשמר לקובץ, בלי לשמור: תוכן החלקים, כי בעטיפה של הקובץ רשומה השעה
  const saved = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js'),
        { writeWordDocx } = await import('ky/src/word/wordmode.js'),
        { zipParts } = await import('ky/src/io/docx/parts.js'),
        { bytes } = await writeWordDocx(app.view.state.doc, app.tab.meta, app.tab.wordPkg),
        read = zipParts(bytes.slice().buffer)
      const names = read.names().filter(n => !n.endsWith('/'))
      return (await Promise.all(names.map(async n => new TextDecoder().decode(await read(n, true))))).join()
    })
  const before = await saved()
  await p.click('[data-write=word]')
  out.drawn = await until(() => !!document.querySelector('.wp-sheet canvas'))
  // הטקסט שהמנוע מחזיק, אחרי שהעמודים התעדכנו
  const engineText = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js'),
        v = app.wordPages.view
      await v.settled()
      const [paras] = await v.engine.run([['paragraphs']])
      return paras.map(x => x[1]).join('\n')
    })
  await engineText()
  out.sameFile = (await saved()) === before
  const box = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      v = app.wordPages.view,
      [paras] = await v.engine.run([['paragraphs']]),
      para = paras.find(x => x[1].length > 5),
      [c] = await v.engine.run([['caret', para[0], 3, 0]]),
      r = v.sheets.getBoundingClientRect()
    return [r.left + v.left(c[0]) + c[1] * v.scale, r.top + v.pages[c[0]].top + (c[2] + c[3] / 2) * v.scale]
  })
  await p.mouse.click(box[0], box[1])
  await p.evaluate(async () => (await import('ky/src/ctx.js')).app.wordPages.view.turns)
  await p.keyboard.type('בדיקה')
  out.typed = (await engineText()).includes('בדיקה')
  out.inDocument = await p.evaluate(async () =>
    (await import('ky/src/ctx.js')).app.view.state.doc.textContent.includes('בדיקה')
  )
  await p.keyboard.press('Backspace')
  const text = await engineText()
  out.deleted = text.includes('בדיק') && !text.includes('בדיקה')
  // אות שלא שינתה את השורות מחושבת לבדה. חישוב של כל המסמך נותן אותם עמודים
  out.sameAsWhole = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      v = app.wordPages.view,
      look = async () => {
        const [d] = await v.engine.run([['draw', v.near, 1]])
        return [...new Uint8Array(await crypto.subtle.digest('SHA-256', d.pixels))].join()
      }
    const quick = await look()
    v.redo()
    await v.settled()
    return quick === (await look())
  })
  // הערה חדשה נפתחת בחלון שכולו על המסך, ולא ליד הציון שבעורך המוסתר
  await p.keyboard.down('Control')
  await p.keyboard.down('Alt')
  await p.keyboard.press('KeyF')
  await p.keyboard.up('Alt')
  await p.keyboard.up('Control')
  await p.waitForSelector('.note-editor.ProseMirror-focused')
  await p.keyboard.type('הערה חדשה')
  out.noteInView = await p.evaluate(() => {
    const note = document.querySelector('.note-editor'),
      r = note.getBoundingClientRect(),
      hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return note.textContent === 'הערה חדשה' && !!hit && note.contains(hit)
  })
  await p.keyboard.press('Escape')
  out.noteClosed = await until(() => !document.querySelector('.note-editor'))
  await engineText()
  // הערה שכבר במסמך, מסוג בלי מקש משלו
  out.noteHint = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      { goInNote } = await import('ky/src/ui/pages/innote.js'),
      bare = app.meta.systems.filter(s => !s.key).map(s => s.id),
      found = []
    app.view.state.doc.descendants(n => void (bare.includes(n.attrs.sys) && found.push(n.attrs.id)))
    await goInNote(found[0], 0)
    return document.querySelector('.note-panel.open .hint').textContent
  })
  await p.keyboard.press('Escape')
  await until(() => !document.querySelector('.note-editor'))
  out.zoom = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      sheet = document.querySelector('.wp-sheet'),
      was = sheet.clientWidth
    app.ui.zoomTo(1.5)
    return sheet.clientWidth > was
  })
  // חיבור רגיל: האפשרות לא מוצגת, והחזרה למסמך מחזירה אליה
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      F = await import('ky/src/io/fileops.js'),
      { newDocMeta } = await import('ky/src/doc/model.js')
    window.__tab = app.tab
    F.addTab(
      F.makeTab(
        app.view.state.schema.nodeFromJSON({ type: 'doc', content: [{ type: 'paragraph' }] }),
        newDocMeta('רגיל')
      )
    )
  })
  await w(400)
  await p.click('[data-write=word]')
  await w(200)
  out.greyInBook =
    !(await button()) &&
    !(await p.$('.wp-pane')) &&
    (await p.evaluate(() => document.querySelector('.toast').textContent.includes('docx')))
  await p.evaluate(async () => (await import('ky/src/io/fileops/tabs.js')).switchTab(window.__tab))
  out.back = await until(() => !!document.querySelector('.wp-sheet canvas'))
  await engineText()
  // המנוע נופל: המסמך חוזר לדפים הרגילים עם מה שנכתב
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.wordPages.view.engine.stop()
    app.view.dispatch(app.view.state.tr.insertText('ועוד', app.view.state.selection.from))
  })
  out.fellBack = await until(() => !document.querySelector('.wp-pane') && !!document.querySelector('.toast'))
  out.kept = await p.evaluate(async () =>
    (await import('ky/src/ctx.js')).app.view.state.doc.textContent.includes('ועוד')
  )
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
