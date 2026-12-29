// usage: node shotapp.js <html> <scenario-js> <out.png>  – צילום של כל חלון התוכנה אחרי תרחיש
const puppeteer = require('puppeteer-core'),
  fs = require('fs')
;(async () => {
  const [html, scen, out] = process.argv.slice(2)
  const b = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true
  })
  const p = await b.newPage()
  await p.setViewport({ width: 1400, height: 950 })
  const errs = []
  p.on('pageerror', e => errs.push(String(e)))
  await p.goto('file://' + html)
  await new Promise(r => setTimeout(r, 2500))
  const res = await p.evaluate(`(async()=>{${fs.readFileSync(scen, 'utf8')}})()`)
  await new Promise(r => setTimeout(r, 1500))
  await p.screenshot({ path: out })
  console.log(JSON.stringify(res))
  if (errs.length) console.log('ERRORS', errs)
  await b.close()
})()
