#!/usr/bin/env node
// Linux test adapter for the original pdf.go CLI. Uses Chromium's CDP print engine.
const puppeteer = require('puppeteer-core')
;(async () => {
  const argv = process.argv.slice(2)
  const path = argv
    .find(v => v.startsWith('--print-to-pdf='))
    .split('=')
    .slice(1)
    .join('=')
  const browser = await puppeteer.launch({
    executablePath: process.env.TEST_CHROME,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  })
  try {
    const page = await browser.newPage()
    // Screen media hides #print-root and does not load its fonts.
    await page.emulateMediaType('print')
    const r = await page.goto(argv.at(-1), { waitUntil: 'load' })
    if (!r.ok()) throw new Error('HTTP ' + r.status())
    await page.evaluate(() => document.body.offsetHeight)
    await page.evaluate(() => document.fonts.ready)
    await page.pdf({ path, preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false })
  } finally {
    await browser.close()
  }
})().catch(e => {
  console.error(e)
  process.exitCode = 1
})
