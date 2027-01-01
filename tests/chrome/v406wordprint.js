// הדפסה ו־PDF של תצוגת העימוד של מסמך Word: ה־PDF של הדפדפן נבנה מהעמודים שבתצוגה – אותו מספר עמודים, אותה מידה, וכל שורה
// באותו מקום ובאותו טקסט; כשהתצוגה פתוחה גם ההדפסה הרגילה מדפיסה אותה, וכשנסגרה המסמך מודפס כמו קודם
// usage: node v406wordprint.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path')
const html = path.resolve(process.argv[2] || path.join(__dirname, '../../source/KtavYad.html'))
const docx = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/notes4.docx')).toString('base64')
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true
  })
  const p = await b.newPage(),
    errs = []
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  await p.setViewport({ width: 1400, height: 1000 })
  await p.evaluateOnNewDocument(() => {
    window.printed = 0
    window.print = () => window.printed++
    // במסמך יש ציור ותיבה, ולכן לפני ההדפסה נשאלת שאלה (printask.js). הכפתור הראשון: להדפיס בכל זאת
    setInterval(() => document.querySelector('.dlg[aria-label="לפני ההדפסה"] .dlg-foot .btn')?.click(), 100)
  })
  await p.goto('file://' + html)
  await new Promise(r => setTimeout(r, 2000))
  const call = fn => p.evaluate(`(${fn})()`)
  // ההדפסה הרגילה: מה שנבנה להדפסה, בלי המזהים
  const usual = `async () => {
    const { runCommand } = await import('ky/src/commands.js')
    const was = window.printed
    runCommand('print')
    for (let i = 0; i < 100 && window.printed === was; i++) await new Promise(r => setTimeout(r, 100))
    const html = document.querySelector('#print-root').innerHTML.replace(/ (?:id|data-[a-z-]+)="[^"]*"/g, '')
    window.dispatchEvent(new Event('afterprint'))
    await new Promise(r => setTimeout(r, 300))
    return html
  }`
  await p.evaluate(async b64 => {
    const F = await import('ky/src/io/fileops.js')
    await F.openFile(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'notes4.docx'))
    await new Promise(r => setTimeout(r, 1200))
  }, docx)
  const plain = await call(usual)
  const out = { usualBuilt: plain.length > 1000 }
  const open = template =>
    p.evaluate(async template => {
      const { app } = await import('ky/src/ctx.js')
      const { events } = await import('ky/src/ctx/events.js')
      const ready = act => {
        const done = events.once('word-layout-ready', 20000)
        act()
        return done
      }
      if (!document.querySelector('.wl-pane')) {
        app.prefs.wordLayout = true
        events.emit('word-layout')
        await ready(() => document.querySelector('.wb-layout').click())
      }
      const s = document.querySelector('.wl-pane select')
      if (s.value !== template)
        await ready(() => {
          s.value = template
          s.dispatchEvent(new Event('change'))
        })
    }, template)
  // המקום של כל שורת טקסט בעמוד, במידות של העמוד עצמו
  const lines = selector =>
    p.evaluate(selector => {
      return [...document.querySelectorAll(selector)].map(page => {
        const box = page.getBoundingClientRect(),
          zoom = box.width / page.offsetWidth,
          list = []
        const walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT)
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          if (n.parentElement.closest('.page-num-tag') || !n.textContent.trim()) continue
          const r = document.createRange()
          r.selectNodeContents(n)
          for (const q of r.getClientRects())
            list.push([
              (q.left - box.left) / zoom,
              (q.top - box.top) / zoom,
              q.width / zoom,
              n.textContent.slice(0, 12)
            ])
        }
        return list
      })
    }, selector)
  for (const template of ['mb', 'gemara', 'parallel']) {
    await open(template)
    const was = await p.evaluate(() => window.printed)
    await p.evaluate(() => document.querySelector('.wl-print').click())
    await p.waitForFunction(was => window.printed > was, { timeout: 20000 }, was)
    const screen = await lines('.wl-pane .page')
    const pdf = Buffer.from(await p.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1')
    // גם בקובץ: הדפים מוצגים כמו שיודפסו
    await p.emulateMediaType('print')
    const paper = await lines('#print-root > .page')
    await p.emulateMediaType(null)
    const boxes = [...pdf.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map(m =>
      m[1].trim().split(/\s+/).slice(2).map(Math.round)
    )
    const far = screen.flatMap((list, i) =>
      list.filter((a, k) => {
        const c = paper[i]?.[k]
        return !c || a[3] !== c[3] || [0, 1, 2].some(j => Math.abs(a[j] - c[j]) > 1)
      })
    )
    out[template] = {
      pages: screen.length > 1 && screen.length === paper.length && screen.length === boxes.length,
      size: [...new Set(boxes.map(String))],
      lines: screen.flat().length > 100,
      moved: far.length
    }
    await p.evaluate(() => window.dispatchEvent(new Event('afterprint')))
    if (process.env.PDF_OUT) fs.writeFileSync(path.join(process.env.PDF_OUT, template + '.pdf'), pdf, 'latin1')
  }
  // כשהתצוגה פתוחה גם ההדפסה הרגילה מדפיסה אותה, ואחרי שנסגרה – את המסמך כמו קודם
  out.usualFollowsView = (await call(usual)) !== plain
  out.viewStays = await p.evaluate(() => !!document.querySelector('.wl-pane .page'))
  await p.evaluate(async () => (await import('ky/src/ui/pages/wordlayout.js')).close())
  out.usualSame = (await call(usual)) === plain
  if (errs.length) out.errs = errs
  console.log(JSON.stringify(out))
  await b.close()
})()
