// "זה לצד זה", מעבר ממסמך Word פתוח לחיבור וחזרה אליו: חלונית העימוד נפתחת עם העמודים של החיבור, ולא ריקה
// usage: node v436booktab.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path')
const read = f => fs.readFileSync(path.join(__dirname, f))
;(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    defaultViewport: { width: 1300, height: 800 }
  })
  const p = (await browser.pages())[0],
    errors = []
  p.on('dialog', d => d.accept())
  p.on('pageerror', e => errors.push(String(e).slice(0, 150)))
  await p.goto('file://' + path.resolve(process.argv[2]), { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  await p.waitForFunction(async () => !!(window.__app = (await import('ky/src/ctx.js')).app).tab)
  const pages = () =>
    p.waitForSelector('.pages-wrap .page', { timeout: 15000 }).then(
      () => true,
      () => false
    )
  const openWord = b64 =>
    p.evaluate(async x => {
      const { openWord } = await import('ky/src/io/fileops.js')
      await openWord(new File([Uint8Array.from(atob(x), c => c.charCodeAt(0))], 'a.docx'))
    }, b64)
  // העימוד של הלשונית הקודמת נגמר. בלי זה הוא מתחיל מחדש מעצמו, והתקלה לא נראית
  const quiet = () => p.waitForFunction(() => !window.__app.pv.state.running, { polling: 100 })

  const out = {}
  await p.evaluate(() => window.__app.ui.setView('split'))
  out.blank = await pages()
  await openWord(read('../fixtures/wordmode/parted.docx').toString('base64'))
  await quiet()
  out.word = await p.evaluate(() => document.querySelector('.pages-wrap').closest('.hidden') !== null)
  await p.evaluate(
    async text => (await import('ky/src/io/fileops.js')).openText(text, 'x.ktav'),
    read('../../examples/writing.ktav').toString('utf8')
  )
  out.book = await pages()
  for (const name of ['a.docx', 'x.ktav']) {
    await quiet()
    await p.evaluate(async n => {
      const { switchTab } = await import('ky/src/io/fileops.js')
      switchTab(window.__app.tabs.find(t => !!t.meta.word === (n === 'a.docx')))
    }, name)
  }
  out.back = await pages()
  out.errors = errors
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
  process.exit(0)
})().catch(e => {
  console.log(JSON.stringify({ error: String(e.stack || e).slice(0, 400) }))
  process.exit(1)
})
