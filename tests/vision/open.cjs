// Browser tests use a fresh temporary profile for each run.
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const assert = require('node:assert/strict')
module.exports = async function run(test) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 840 } })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(12000)
    await page.goto(pathToFileURL(path.resolve(process.argv[2])).href)
    await page.waitForFunction(() => window.__ky?.ready)
    await test(page)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
