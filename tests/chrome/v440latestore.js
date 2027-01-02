// מאגר הטיוטות של הדפדפן עונה באיחור (מחשב עמוס): מי שכבר סימן או כתב בחיבור לא מאבד את הסמן ואת הסימון כשהפתיחה
// נגמרת (app/startup.js)
const puppeteer = require('puppeteer-core')
const path = require('path')
const wait = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--allow-file-access-from-files']
  })
  const p = await b.newPage(),
    errors = []
  p.on('pageerror', e => errors.push(e.message))
  await p.evaluateOnNewDocument(() => {
    if (!localStorage.getItem('ktav-studio-prefs'))
      localStorage.setItem('ktav-studio-prefs', JSON.stringify({ startScreen: false }))
    // הקריאות מהמאגר לא נגמרות עד שהבדיקה משחררת אותן
    const real = IDBDatabase.prototype.transaction,
      held = []
    let open = false
    // גם קריאה שנגמרת אחרי השחרור מקבלת תשובה, ולא נשארת תלויה
    window.answer = () => {
      open = true
      held.splice(0).forEach(f => f())
    }
    IDBDatabase.prototype.transaction = function (...a) {
      const t = real.apply(this, a)
      if (a[1] === 'readonly')
        Object.defineProperty(t, 'oncomplete', {
          set: f => t.addEventListener('complete', () => (open ? f() : held.push(f)))
        })
      return t
    }
  })
  await p.goto(require('url').pathToFileURL(path.resolve(process.argv[2])).href)
  await p.waitForFunction(() => window.__ky?.tab && document.querySelector('.ProseMirror p'), {
    timeout: 60000,
    polling: 50
  })
  // העמוד עוד זז כשהתצוגה נפתחת, ולחיצה על המקום הקודם של הפסקה לא נופלת בה
  await p.waitForFunction(
    () => {
      const { x, y, width, height } = document.querySelector('.ProseMirror p').getBoundingClientRect(),
        place = [x, y, width, height].join()
      if (place !== window.place) Object.assign(window, { place, since: performance.now() })
      return performance.now() - window.since > 400
    },
    { timeout: 60000, polling: 50 }
  )
  await p.click('.ProseMirror p')
  const state = () =>
    p.evaluate(() => {
      const { view, ready } = window.__ky,
        { from, to } = view.state.selection
      return [!!ready, view.state.doc.textContent, view.state.doc.textBetween(from, to)]
    })
  await p.keyboard.type('ענן קשת נחל')
  await wait(300)
  await p.keyboard.down('Control')
  await p.keyboard.down('Shift')
  await p.keyboard.press('ArrowRight') // המילה האחרונה
  await p.keyboard.up('Shift')
  await p.keyboard.up('Control')
  await wait(300)
  const out = { before: await state() }
  await p.evaluate(() => window.answer())
  await p.waitForFunction(() => window.__ky.ready, { timeout: 60000, polling: 50 })
  await wait(500)
  out.after = await state()
  console.log(JSON.stringify({ ...out, errors }, null, 1))
  await b.close()
})()
