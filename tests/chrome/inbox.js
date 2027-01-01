// חלון אחד – המפעיל מוסיף קובץ ל־open/inbox.js והחלון הפתוח פותח אותו בלשונית חדשה (בלי חלון נוסף)
const puppeteer = require('puppeteer-core'),
  opened = require('./opened.js'),
  fs = require('fs'),
  path = require('path'),
  os = require('os')
;(async () => {
  const html = process.argv[2]
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kyinbox-'))
  fs.mkdirSync(path.join(dir, 'open'))
  fs.copyFileSync(html, path.join(dir, 'KtavYad.html'))
  const put = (id, name, text) =>
    fs.writeFileSync(
      path.join(dir, 'open', id + '.js'),
      'window.__kyOpen=' + JSON.stringify({ name, b64: Buffer.from(text).toString('base64') }) + ';'
    )
  const inbox = list =>
    fs.writeFileSync(path.join(dir, 'open', 'inbox.js'), 'window.__kyInbox=' + JSON.stringify(list) + ';')
  inbox([{ id: 'old1', word: false, t: 1 }])
  put('old1', 'ישן.txt', 'קובץ ישן שלא ייפתח שוב')
  put('first1', 'ראשון.txt', 'קובץ ראשון מהמפעיל')
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud-' + Date.now()
  })
  const p = await b.newPage()
  await p.setViewport({ width: 1400, height: 1000 })
  const errs = []
  p.on('pageerror', e => errs.push(String(e)))
  const w = ms => new Promise(r => setTimeout(r, ms))
  await p.goto('file://' + path.join(dir, 'KtavYad.html') + '?open=first1')
  await opened(p, 3500)
  const st = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      return {
        n: app.tabs.length,
        titles: app.tabs.map(t => t.meta.title),
        active: app.view.state.doc.textContent.slice(0, 30),
        url: location.search
      }
    })
  const r = { start: await st() }
  put('new2', 'שני.txt', 'קובץ שני שנשלח לחלון הפתוח')
  inbox([
    { id: 'old1', word: false, t: 1 },
    { id: 'new2', word: false, t: 2 }
  ])
  await w(2500)
  r.afterInbox = await st()
  await w(2000)
  r.noRepeat = (await st()).n
  console.log(JSON.stringify(r))
  if (errs.length) console.log('ERRORS', errs.slice(0, 5))
  await b.close()
  fs.rmSync(dir, { recursive: true, force: true })
})()
