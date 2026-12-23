const puppeteer = require('puppeteer-core')
;(async () => {
  const [html, out, w, h, wait, js] = process.argv.slice(2)
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: true })
  const p = await b.newPage()
  await p.setViewport({ width: +w || 1400, height: +h || 850 })
  const errs = []
  p.on('pageerror', e => errs.push(String(e)))
  await p.goto('file://' + html)
  await new Promise(r => setTimeout(r, +wait || 2500))
  if (js) {
    console.log(await p.evaluate(js))
  }
  await new Promise(r => setTimeout(r, 1500))
  await p.screenshot({ path: out })
  console.log(errs.slice(0, 5))
  await b.close()
})()
