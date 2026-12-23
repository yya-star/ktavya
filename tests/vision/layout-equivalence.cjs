// Compare real page geometry and text against the last released standalone file.
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
  try {
    for (const scale of [1, 1.25]) {
      const results = []
      for (const file of process.argv.slice(2, 4)) {
        const page = await browser.newPage({ viewport: { width: 1280, height: 850 }, deviceScaleFactor: scale })
        await page.goto(pathToFileURL(path.resolve(file)).href)
        await page.waitForFunction(() => window.__ky?.ready)
        await page.evaluate(() => document.fonts.ready)
        const rows = []
        for (const script of ['exh', 'exhg']) {
          const code = fs.readFileSync(path.join(__dirname, '../chrome', script + '.js'), 'utf8')
          const data = await page.evaluate('(async()=>{' + code + '})()')
          assert.equal(data.length, 9)
          for (const r of data) {
            assert.equal(r[4], 'bad=0')
            r[3] = 'time-independent'
          }
          rows.push(...data)
        }
        results.push(rows)
        await page.close()
      }
      assert.deepEqual(results[0], results[1])
      console.log('PASS version 15 versus 16: 18 equal geometry/text/issue snapshots, scale', scale)
    }
  } finally {
    await browser.close()
  }
})().catch(e => {
  console.error(e)
  process.exitCode = 1
})
