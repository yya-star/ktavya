// בפתיחה – מיקוד בחיבור האחרון; העדפה startNew=true – חיבור חדש + הודעה עם חזרה
const puppeteer = require('puppeteer-core')
;(async () => {
  const html = process.argv[2]
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud-' + Date.now()
  })
  const p = await b.newPage()
  p.on('dialog', d => d.accept()) /* יציאה עם שינויים שואלת (beforeunload) – מאשרים כמו משתמש */
  await p.setViewport({ width: 1400, height: 1000 })
  const errs = []
  p.on('pageerror', e => errs.push(String(e)))
  const w = ms => new Promise(r => setTimeout(r, ms))
  await p.goto('file://' + html)
  await w(2500)
  const st = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      return {
        n: app.tabs.length,
        active: app.tab.meta.title,
        text: app.view.state.doc.textContent.slice(0, 20),
        toast: [...document.querySelectorAll('.toast, .alert-bar .ab-msg')].map(t => t.textContent).join('|')
      }
    })
  const r = { first: await st() }
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const F = await import('ky/src/io/fileops.js')
    const { schema } = await import('ky/src/doc/schema.js')
    const { newDocMeta } = await import('ky/src/doc/model.js')
    const { newId } = await import('ky/src/util.js')
    for (const t of ['ראשון', 'שני', 'שלישי']) {
      const doc = schema.nodes.doc.create(
        null,
        schema.nodes.paragraph.create({ id: newId() }, schema.text('תוכן ' + t))
      )
      F.addTab(F.makeTab(doc, newDocMeta(t), { dirty: true }))
    }
    F.switchTab(app.tabs.find(t => t.meta.title === 'שני'))
    for (const t of app.tabs) await F.saveDraft(t)
  })
  await w(1500)
  await p.reload()
  await w(3000)
  r.defaultReload = await st()
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.prefs.startNew = true
    app.savePrefs()
  })
  await p.reload()
  await w(3000)
  r.startNewReload = await st()
  r.toastBtn = await p.evaluate(() => {
    const bt = [...document.querySelectorAll('.toast button')].find(x => /חזרה/.test(x.textContent))
    if (bt) {
      bt.click()
      return bt.textContent
    }
    return null
  })
  await w(300)
  r.afterBtn = await st()
  console.log(JSON.stringify(r, null, 1))
  if (errs.length) console.log('ERRORS', errs)
  await b.close()
})()
