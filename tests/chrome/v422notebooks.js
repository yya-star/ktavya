// מחברות מול המפעיל עצמו: תיקייה שנבחרה מוצגת במקטעים ובדפים, דף חדש נפתח לכתיבה ונשמר לבד, מעבר בין דפים
// בלשונית אחת, קישור לקובץ ממקום אחר והסרה שלו, חיפוש בכל המחברת. שום קובץ קיים לא זז, לא נמחק ולא נדרס.
// הקוד של המחברות נטען רק כשפותחים את החלונית.
// usage: node v422notebooks.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky422-')),
  home = path.join(root, 'home'),
  book = path.join(root, 'שיעורים'),
  build = path.join(root, 'build'),
  picked = path.join(root, 'picked.txt'),
  bin = path.join(build, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv')
for (const d of [home, build, path.join(book, 'ברכות'), path.join(book, 'שבת')]) fs.mkdirSync(d, { recursive: true })
const go = path.join(__dirname, '../../source/windows-exe-go')
for (const n of fs.readdirSync(go))
  if (/\.(go|mod|sum|png|ico)$/.test(n)) fs.copyFileSync(path.join(go, n), path.join(build, n))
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
  KTAVYA_TEST_PICK: picked,
  KTAVYA_PORT: String(47980 + Math.floor(Math.random() * 20)),
  KTAVYA_GRACE_MS: '1500',
  KTAVYA_FIRST_MS: '60000'
}
const write = (dir, name, text) => {
  const file = path.join(dir, name + '.ktav')
  const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }
  fs.writeFileSync(
    file,
    JSON.stringify({ format: 'ktav-yad', version: 1, docId: 'd-' + name, meta: { title: name }, doc })
  )
  return file
}
;(async () => {
  const out = {}
  write(path.join(book, 'ברכות'), 'א', 'תפוז ראשון')
  write(path.join(book, 'ברכות'), 'ב', 'בלי כלום')
  write(path.join(book, 'שבת'), 'ג', 'כאן תפוז וגם תפוז')
  const linked = write(root, 'ממקום אחר', 'תפוז רחוק')
  fs.copyFileSync(path.join(__dirname, '../shared/notes-foreign.docx'), path.join(book, 'שבת', 'דף חדש.docx'))
  const originals = [path.join(book, 'ברכות', 'א.ktav'), path.join(book, 'שבת', 'ג.ktav'), linked],
    kept = path.join(book, 'שבת', 'דף חדש.docx')
  const snap = () => [...originals, kept].map(f => fs.readFileSync(f).toString('base64')).join()
  const before = snap()
  const launcher = spawn(bin, ['--serve-only'], { env })
  const url = await new Promise((res, rej) => {
    let text = ''
    launcher.stdout.on('data', d => {
      const m = (text += d).match(/KTAVYA_URL=(\S+)/)
      if (m) res(m[1])
    })
    launcher.on('exit', c => rej(Error('exit ' + c)))
  })
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-component-update'],
    headless: true,
    defaultViewport: { width: 1300, height: 800 },
    userDataDir: path.join(root, 'chrome')
  })
  const p = (await browser.pages())[0],
    errs = []
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  const until = (f, ...a) => p.waitForFunction(f, { timeout: 15000, polling: 50 }, ...a)
  const shot = async name => process.env.SHOTS && p.screenshot({ path: path.join(process.env.SHOTS, name + '.png') })
  const rows = () => p.$$eval('.nb-row .nb-t', list => list.map(x => x.textContent))
  const press = text =>
    p.evaluate(t => {
      const hit = [...document.querySelectorAll('.nb-strip button, .ol-notebook button, .menu .mi')].find(b =>
        b.textContent.includes(t)
      )
      if (!hit) throw Error('אין ' + t)
      hit.click()
    }, text)
  const title = t => until(x => window.app.tab?.meta.title === x, t)
  try {
    await p.goto(url, { waitUntil: 'load' })
    await p.waitForSelector('.ProseMirror')
    await until(async () => (window.app = (await import('ky/src/ctx.js')).app).tab)
    await until(() => {
      const plain = [...document.querySelectorAll('button')].find(b => /מסמך רגיל/.test(b.textContent))
      plain?.click()
      return !!plain
    })
    out.notLoadedAtStart = !(await p.$('.nb-strip'))

    await p.$eval('.side-ic[data-pane=notebook]', x => x.click())
    await until(() => document.querySelector('.nb-start'))
    await shot('1-start')
    fs.writeFileSync(picked, book)
    await press('פתיחת תיקייה')
    await until(() => document.querySelectorAll('.nb-row').length === 2)
    out.sections = await p.$$eval('.nb-tab', l => l.map(x => x.textContent))
    out.pages = await rows()

    // חזרה לחלון בלי שינוי בתיקייה לא מחליפה את השורות, ולכן לחיצה שמחזירה לחלון לא הולכת לאיבוד
    out.sameRows = await p.evaluate(async () => {
      const row = document.querySelector('.nb-row')
      window.dispatchEvent(new Event('focus'))
      await new Promise(done => setTimeout(done, 700))
      return row.isConnected
    })

    const tabs0 = await p.evaluate(() => window.app.tabs.length)
    await p.click('.nb-row')
    await title('א')
    await p.click('.nb-row:nth-of-type(2)')
    await title('ב')
    await until(n => window.app.tabs.length <= n + 1, tabs0)
    out.oneTab = await p.evaluate(() => window.app.tabs.filter(t => t.handle).length)
    out.marked = await p.$eval('.nb-row[aria-current]', x => x.textContent)

    // דף חדש: השם ברשימה, Enter, וכותבים. השם כבר תפוס בתיקייה, ולכן הקובץ החדש מקבל מספר
    await p.evaluate(() => [...document.querySelectorAll('.nb-tab')].find(x => x.textContent === 'שבת').click())
    await until(() => document.querySelector('.nb-row .nb-t')?.textContent !== 'א')
    await p.click('.nb-new')
    await p.waitForSelector('.nb-name')
    await p.keyboard.press('Enter')
    await until(() => window.app.tab?.fileName === 'דף חדש 2.docx')
    await until(() => window.app.view.hasFocus())
    await p.keyboard.type('מילה ראשונה')
    out.newFirst = await rows()
    await until(() => window.app.tab.lastAutoSave && !window.app.tab.dirty)
    const made = path.join(book, 'שבת', 'דף חדש 2.docx')
    out.savedAlone = fs.statSync(made).size > 0
    await p.keyboard.type(' ושנייה')
    await shot('2-page')

    // יציאה מהדף מיד אחרי ההקלדה שומרת אותו, וחזרה אליו מציגה את מה שנכתב
    await p.evaluate(() => [...document.querySelectorAll('.nb-row')].find(x => x.textContent === 'ג').click())
    await title('ג')
    await until(() => !window.app.tabs.some(t => t.fileName === 'דף חדש 2.docx'))
    await p.evaluate(() => [...document.querySelectorAll('.nb-row')].find(x => x.textContent === 'דף חדש 2').click())
    await until(() => window.app.tab?.fileName === 'דף חדש 2.docx')
    out.cameBack = await p.evaluate(() => window.app.view.state.doc.textContent)

    // קישור: הקובץ נשאר במקומו, גם בהסרה
    fs.writeFileSync(picked, linked)
    await p.click('.nb-group .nb-add')
    await until(() => document.querySelector('.nb-link'))
    out.link = await p.$eval('.nb-link', x => [
      x.querySelector('.nb-t').textContent,
      x.title.startsWith('קישור. הקובץ נמצא ב')
    ])
    await shot('3-link')

    await p.type('.nb-q', 'תפוז')
    await until(() => /נמצא ב/.test(document.querySelector('.nb-body [role=status]')?.textContent || ''))
    out.found = [
      await p.$eval('.nb-body [role=status]', x => x.textContent),
      (await rows()).sort(),
      (await p.$$('.nb-hit')).length
    ]
    await shot('4-search')
    await p.evaluate(() => {
      const row = [...document.querySelectorAll('.nb-row')].find(x => x.textContent.startsWith('ג'))
      row.nextElementSibling.nextElementSibling.click()
    })
    await title('ג')
    await until(() => window.app.view.state.selection.from > 10)
    out.jumped = await p.evaluate(() => {
      const { from, to } = window.app.view.state.selection
      return window.app.view.state.doc.textBetween(from, to)
    })

    await p.evaluate(() => [...document.querySelectorAll('.nb-tab')].find(x => x.textContent === 'שבת').click())
    await until(() => document.querySelector('.nb-link small bdi'))
    await p.click('.nb-link', { button: 'right' })
    await press('הסרה מהמחברת')
    await until(() => !document.querySelector('.nb-link'))
    out.toast = await p.$$eval('.toast', l => l.some(x => x.textContent.includes('נשאר במקומו')))

    // קובץ שנוסף בסייר הקבצים מופיע בחזרה לחלון
    write(path.join(book, 'שבת'), 'מבחוץ', 'x')
    await p.evaluate(() => {
      document.activeElement?.blur()
      window.dispatchEvent(new Event('focus'))
    })
    await until(() => [...document.querySelectorAll('.nb-row')].some(x => x.textContent === 'מבחוץ'))
    out.untouched = snap() === before
    out.order = JSON.parse(fs.readFileSync(path.join(book, '.roshem-notebook.json'), 'utf8')).format

    // בלי החלונית אין פס מקטעים
    await p.$eval('.side-ic[data-pane=struct]', x => x.click())
    out.stripHidden = await p.$eval('.nb-strip', x => x.hidden)
    out.errors = errs
  } catch (e) {
    out.failed = String(e).slice(0, 300)
    out.errors = errs
    await shot('failed')
  }
  console.log(JSON.stringify(out, null, 1))
  await browser.close().catch(() => {})
  launcher.kill()
  setTimeout(() => {
    try {
      fs.rmSync(root, { recursive: true, force: true })
    } catch {} // ב־Windows המפעיל עוד יכול להחזיק את התיקייה
    process.exit(0)
  }, 300)
})()
