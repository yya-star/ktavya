// קובץ שנפתח לפני שמאגר הטיוטות ענה: הסמן נשאר בתחילת הקובץ, ולא קופץ לסופו כשהפתיחה של התוכנה נגמרת.
// בלי קובץ כזה הסמן עומד בסוף החיבור, כמו תמיד
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path')
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true
  })
  const text = fs.readFileSync(path.join(__dirname, '../../examples/writing.ktav'), 'utf8'),
    out = {}
  for (const early of [true, false]) {
    // פרופיל נקי: בלי החיבור של הסיבוב הקודם
    const own = await b.createBrowserContext(),
      p = await own.newPage()
    // המאגר עונה כשהבדיקה אומרת
    await p.evaluateOnNewDocument(() => {
      const { getAllKeys } = IDBObjectStore.prototype,
        complete = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, 'oncomplete').set,
        gate = new Promise(r => (window.answer = r))
      IDBObjectStore.prototype.getAllKeys = function (...args) {
        window.asked = true
        Object.defineProperty(this.transaction, 'oncomplete', {
          set: fn => complete.call(this.transaction, e => gate.then(() => fn(e)))
        })
        return getAllKeys.apply(this, args)
      }
    })
    await p.goto('file://' + path.resolve(process.argv[2]), { waitUntil: 'domcontentloaded' })
    await p.waitForSelector('.ProseMirror', { timeout: 60000 })
    await p.waitForFunction(() => window.asked)
    out[early ? 'opened' : 'usual'] = await p.evaluate(
      async (text, early) => {
        const { docState } = await import('ky/src/ctx/doc.js'),
          { runtime } = await import('ky/src/ctx/runtime.js'),
          F = await import('ky/src/io/fileops.js')
        const waiting = !runtime.ready
        if (early) await F.openText(text, 'x.ktav')
        window.answer()
        while (!runtime.ready) await new Promise(r => setTimeout(r, 30))
        const { doc, selection } = docState.view.state
        return { waiting, start: selection.from === 1, end: selection.to === doc.content.size - 1 }
      },
      text,
      early
    )
    await own.close()
  }
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})().catch(e => {
  console.log(JSON.stringify({ error: String(e).slice(0, 300) }))
  process.exit(1)
})
