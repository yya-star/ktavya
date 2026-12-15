// usage: node harness.js <html> <scenario-js-file> [screenshotPrefix]
const puppeteer = require('puppeteer-core'),
  fs = require('fs')
;(async () => {
  const [html, scen, shot] = process.argv.slice(2)
  const b = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true
  })
  const p = await b.newPage()
  await p.setViewport({ width: 1400, height: 1000 })
  const errs = []
  p.on('pageerror', e => errs.push(String(e)))
  p.on('console', m => {
    if (m.type() === 'error' || m.text().startsWith('LOG')) errs.push(m.text())
  })
  if (process.env.KEEP)
    await p.evaluateOnNewDocument(k => {
      window.KEEP = k
    }, process.env.KEEP)
  if (process.env.NPARA)
    await p.evaluateOnNewDocument(k => {
      window.NPARA = +k
    }, process.env.NPARA)
  if (process.env.SHORT)
    await p.evaluateOnNewDocument(() => {
      window.SHORT = 1
    })
  if (process.env.SEED)
    await p.evaluateOnNewDocument(k => {
      window.SEED = k
    }, process.env.SEED)
  if (process.env.HEAD)
    await p.evaluateOnNewDocument(k => {
      window.HEAD = k
    }, process.env.HEAD)
  if (process.env.V)
    await p.evaluateOnNewDocument(k => {
      window.V = k
    }, process.env.V)
  if (process.env.DROP)
    await p.evaluateOnNewDocument(k => {
      window.DROP = k
    }, process.env.DROP)
  if (process.env.TPL)
    await p.evaluateOnNewDocument(k => {
      window.TPL = k
    }, process.env.TPL)
  await p.goto('file://' + html)
  await new Promise(r => setTimeout(r, 2500))
  const code = fs.readFileSync(scen, 'utf8')
  const res = await p.evaluate(`(async()=>{${code}})()`)
  console.log(JSON.stringify(res, null, 1))
  if (shot) {
    const n = await p.evaluate(() => document.querySelectorAll('#T-out article.page').length)
    for (let i = 0; i < Math.min(n, 8); i++) {
      const el = (await p.$$('#T-out article.page'))[i]
      await el.screenshot({ path: `${shot}-${i}.png` })
    }
  }
  if (errs.length) console.log('ERRORS', errs.slice(0, +(process.env.NERR || 10)))
  await b.close()
})()
