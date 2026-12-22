// Repeat the existing timing scenario in isolation and retain raw measurements.
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
;(async () => {
  const scenario = fs.readFileSync(path.join(__dirname, '../chrome/v341t.js'), 'utf8')
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
  try {
    const results = []
    for (const which of [0, 1, 1, 0, 0, 1]) {
      const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } })
      await page.goto(pathToFileURL(path.resolve(process.argv[2 + which])).href)
      await page.waitForFunction(() => window.__ky?.ready)
      await page.evaluate(() => document.fonts.ready.then(() => true))
      const sample = await page.evaluate('(async()=>{' + scenario + '})()')
      results.push({ build: which === 0 ? 'previous' : 'current', ...sample })
      await page.close()
    }
    console.log(JSON.stringify(results, null, 2))
  } finally {
    await browser.close()
  }
})()
