// כתיבה על הדף – ביטול (Ctrl+Z), מיקום הסמן אחרי הקלדה, הקלדה מהירה ומחיקה, והתאמה בין העמוד למסמך.
// הכול דרך המקלדת והעכבר, בפרופיל דפדפן נקי.
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path')
const html = process.argv[2]
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud311-' + Date.now()
  })
  const p = (await b.pages())[0]
  p.on('dialog', d => d.accept())
  const errs = []
  p.on('pageerror', e => errs.push(String(e).slice(0, 160)))
  await p.setViewport({ width: 1500, height: 950 })
  await p.goto('file://' + html, { waitUntil: 'domcontentloaded' })
  await w(2500)
  const ex = fs.readFileSync(path.join(__dirname, '../../examples/writing.ktav'), 'utf8')
  await p.evaluate(async t => {
    const F = await import('ky/src/io/fileops.js')
    await F.openText(t, 'x.ktav')
  }, ex)
  await w(800)
  await p.evaluate(async () => {
    const { runCommand } = await import('ky/src/commands.js')
    runCommand('view_onpage')
  })
  await w(2500)
  const out = {}
  const docText = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      return app.view.state.doc.textContent
    })
  const orig = await docText()
  // לחיצה באמצע פסקת גוף בעמוד
  const pt = await p.evaluate(() => {
    const pc = [...document.querySelectorAll('.pages-wrap .flow-piece[data-flow-id]')].filter(x =>
      x.querySelector('[data-bid]')
    )[1]
    const q = pc.getBoundingClientRect()
    return { x: q.x + q.width / 2, y: q.y + q.height / 2 }
  })
  await p.mouse.click(pt.x, pt.y)
  await w(300)
  // הקלדה מהירה (בלי השהיה בין מקשים) ומחיקה של שתי אותיות, לפני שהעימוד מסתיים
  await p.keyboard.type('אבגדה')
  await p.keyboard.press('Backspace')
  await p.keyboard.press('Backspace')
  out.instant = await p.evaluate(() => {
    const t = document.querySelector('.pages-wrap').textContent
    return { typed: t.includes('אבג'), noLeftover: !t.includes('אבגד') }
  })
  await w(1600)
  // מיקום הסמן: ליד סוף "אבג" בעמוד
  out.caret = await p.evaluate(() => {
    const c = document.querySelector('.op-caret')
    if (!c || c.style.display === 'none') return { shown: false }
    const wk = document.createTreeWalker(document.querySelector('.pages-wrap'), NodeFilter.SHOW_TEXT)
    let n,
      hit = null
    while ((n = wk.nextNode())) {
      const i = n.data.indexOf('אבג')
      if (i >= 0) {
        hit = [n, i + 3]
        break
      }
    }
    if (!hit) return { shown: true, found: false }
    const r = document.createRange()
    r.setStart(hit[0], hit[1])
    r.setEnd(hit[0], hit[1])
    const q = r.getClientRects()[0] || r.getBoundingClientRect(),
      cq = c.getBoundingClientRect()
    return {
      shown: true,
      found: true,
      near: Math.abs(cq.left - q.left) <= 4 && Math.abs(cq.top + cq.height / 2 - (q.top + q.height / 2)) <= q.height
    }
  })
  out.docHasTyped = (await docText()).includes('אבג') && !(await docText()).includes('אבגד')
  // סימון אחורה שחוצה את האותיות שהוקלדו ומחיקה – אחרי העימוד העמוד תואם למסמך
  await p.keyboard.down('Shift')
  for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight')
  await p.keyboard.up('Shift')
  await p.keyboard.press('Delete')
  await w(1600)
  out.afterDelete = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { from } = app.view.state.selection
    const $f = app.view.state.doc.resolve(from)
    // הטקסט סביב הסמן במסמך (בלי רווחים) חייב להופיע כך בעמוד
    const o = $f.parentOffset,
      t = $f.parent.textContent,
      around = t.slice(Math.max(0, o - 15), o + 15).replace(/\s+/g, '')
    const page = document.querySelector('.pages-wrap').textContent.replace(/\s+/g, '')
    return { around: around.length >= 10, match: page.includes(around) }
  })
  // ביטול: Ctrl+Z עד שהמסמך חוזר למקור
  for (let i = 0; i < 6 && (await docText()) !== orig; i++) {
    await p.keyboard.down('Control')
    await p.keyboard.press('KeyZ')
    await p.keyboard.up('Control')
    await w(250)
  }
  out.undoRestores = (await docText()) === orig
  await w(1600)
  out.pageAfterUndo = await p.evaluate(() => !document.querySelector('.pages-wrap').textContent.includes('אבג'))
  // ושוב קדימה: Ctrl+Y מחזיר את השינוי
  await p.keyboard.down('Control')
  await p.keyboard.press('KeyY')
  await p.keyboard.up('Control')
  await w(300)
  out.redo = (await docText()) !== orig
  out.focus = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    return document.body.classList.contains('onpage') && app.view.hasFocus()
  })
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})()
