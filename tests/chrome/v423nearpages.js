// כתיבה בחיבור גדול בטורים: בזמן הכתיבה רק העמודים שליד המסך בסידור (pagewrite/near.js). העמודים, מה שעל המסך ופס הגלילה
// זהים לסידור המלא; גלילה, קפיצה, ביטול ובחירת הכול עובדים, והדפסה מחזירה את כל העמודים.
// usage: node v423nearpages.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const path = require('path')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    defaultViewport: { width: 1400, height: 850 },
    protocolTimeout: 240000
  })
  const p = await b.newPage(),
    errs = [],
    out = {}
  p.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await p.goto('file://' + path.resolve(process.argv[2]), { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  await w(800)
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      F = await import('ky/src/io/fileops.js'),
      { newDocMeta } = await import('ky/src/doc/model.js'),
      { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js'),
      { TextSelection } = await import('prosemirror-state')
    const meta = newDocMeta('גדול')
    applyNewDocLayout(meta, 'plain')
    meta.settings.printLayout = true
    meta.layout.body.columns = 2
    const sys = meta.systems.find(s => s.role === 'foot').id,
      words = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים בשעת העריכה'.split(' ')
    let seed = 5
    const rnd = n => (seed = (seed * 16807) % 2147483647) % n,
      text = n => ({ type: 'text', text: Array.from({ length: n }, () => words[rnd(words.length)]).join(' ') + ' ' }),
      content = Array.from({ length: 700 }, (_, i) => {
        const n = 15 + rnd(90),
          note = { type: 'note', attrs: { sys, id: 'n' + i }, content: [text(4 + rnd(20))] }
        return { type: 'paragraph', content: i % 3 ? [text(n)] : [text(n), note, text(8)] }
      })
    Object.assign(app.prefs, { writeLayout: 'pages', view: 'write', hugePages: true })
    F.addTab(F.makeTab(app.view.state.schema.nodeFromJSON({ type: 'doc', content }), meta))
    app.ui.applyLayout()
    const pw = app.pageWrite
    Object.assign(window, { app, pw, near: pw.near, TextSelection })
    window.still = async () => {
      let was = ''
      for (let same = 0, i = 0; i < 150 && same < 6; i++) {
        await new Promise(r => setTimeout(r, 100))
        const now = pw.pages.length + '|' + pw.lastMs
        same = now === was && !pw.needFull && app.view.state.doc === pw.doc0 ? same + 1 : 0
        was = now
      }
    }
    // סופי העמודים, המקומות שלהם, והשורות שעל המסך
    window.look = () => {
      const pane = pw.ws.editorPane.getBoundingClientRect(),
        top = pw.paper.getBoundingClientRect().top,
        lines = []
      for (let y = pane.top + 20; y < pane.bottom - 20; y += 30)
        for (const x of [0.35, 0.65]) {
          const at = app.view.posAtCoords({ left: pane.left + pane.width * x, top: y })
          lines.push(at?.pos)
        }
      return {
        breaks: pw.pages.map(g => g.brk && g.brk.kind + g.brk.pos).join(),
        tops: pw.pages.map((_, k) => pw.pageTop(k) - top),
        lines: lines.join(),
        height: pw.ws.editorPane.scrollHeight
      }
    }
    window.caretY = () => Math.round(app.view.coordsAtPos(app.view.state.selection.head).top)
    window.shown = () => pw.pages.filter(g => pw.pageEls.get(g.uid).foot.getClientRects().length).length
    window.goTo = part => {
      let at = 0
      app.view.state.doc.forEach((n, pos) => {
        if (!at && pos > app.view.state.doc.content.size * part) at = pos + 9
      })
      app.view.focus()
      app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, at)).scrollIntoView())
    }
    await window.still()
  })
  const still = () => p.evaluate(() => window.still())
  const same = async () => {
    const a = await p.evaluate(() => window.look())
    const b = await p.evaluate(() => {
      window.near.release()
      return window.look()
    })
    return {
      breaks: a.breaks === b.breaks,
      places: a.tops.every((t, k) => Math.abs(t - b.tops[k]) < 2),
      screen: a.lines === b.lines,
      scrollbar: Math.abs(a.height - b.height) < 3
    }
  }
  const type = async n => {
    for (let i = 0; i < n; i++) await p.keyboard.press(i % 6 === 5 ? 'Space' : 'KeyA')
  }

  await p.evaluate(() => window.goTo(0.5))
  await w(300)
  out.fullAtFirst = await p.evaluate(() => !window.near.on && window.shown() === window.pw.pages.length)
  const y0 = await p.evaluate(() => window.caretY())
  await type(1)
  out.near = await p.evaluate(() => window.near.on && window.shown() < 20)
  out.steady = Math.abs((await p.evaluate(() => window.caretY())) - y0) < 2
  await type(40)
  await still()
  out.afterTyping = await same()
  await type(3)
  await p.keyboard.press('Enter')
  await type(3)
  await still()
  out.nearAgain = await p.evaluate(() => window.near.on)
  out.afterEnter = await same()

  // גלילה: מה שעל המסך בסידור, והסמן לא נעלם מהחיבור
  await type(1)
  await still()
  const scrolled = part =>
    p.evaluate(async part => {
      const pane = window.pw.ws.editorPane
      pane.scrollTop = pane.scrollHeight * part
      await new Promise(r => requestAnimationFrame(() => setTimeout(r, 50)))
      const k = window.pw.currentPage()
      return (
        window.near.on &&
        window.near.from <= k &&
        window.near.to > k &&
        window
          .look()
          .lines.split(',')
          .some(x => +x)
      )
    }, part)
  out.scrollUp = await scrolled(0.05)
  out.scrolledSame = await same()
  await type(1)
  await still()
  out.scrollDown = await scrolled(0.95)
  // הקלדה מחזירה אל הסמן, וביטול במקום רחוק מגיע אליו
  await type(1)
  const visible = () =>
    p.evaluate(() => {
      const y = window.caretY(),
        r = window.pw.ws.editorPane.getBoundingClientRect()
      return y > r.top && y < r.bottom
    })
  out.typedBack = await visible()
  await p.evaluate(() => window.goTo(0.1))
  out.jumped = await visible()
  await type(2)
  await p.evaluate(() => window.goTo(0.9))
  await p.keyboard.down('Control')
  await p.keyboard.press('KeyZ')
  await p.keyboard.up('Control')
  await w(200)
  out.undone = await visible()
  // בחירת הכול
  await type(1)
  const t = Date.now()
  await p.keyboard.down('Control')
  await p.keyboard.press('KeyA')
  await p.keyboard.up('Control')
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(r))))
  out.allSelected =
    Date.now() - t < 5000 &&
    (await p.evaluate(() => window.app.view.state.selection.to >= window.app.view.state.doc.content.size - 2))
  // כתיבה בתוך הערה
  await p.evaluate(() => window.goTo(0.5))
  await type(1)
  await still()
  await p.evaluate(() => window.pw.focusNote('n30'))
  await w(200)
  await p.keyboard.type('xyz')
  out.noteTyped = await p.evaluate(() => window.app.view.state.doc.textContent.includes('xyz'))
  await p.keyboard.press('Escape')
  await still()
  out.afterNote = await same()
  // קצה החיבור
  await p.evaluate(() => window.goTo(0.5))
  await type(1)
  await p.keyboard.down('Control')
  await p.keyboard.press('End')
  await p.keyboard.up('Control')
  await w(200)
  out.ended = await p.evaluate(
    () => window.app.view.state.selection.head >= window.app.view.state.doc.content.size - 2 && !window.near.on
  )
  // הגיליונות להדפסה נבנים מכל העמודים
  await p.evaluate(() => window.goTo(0.5))
  await type(1)
  await still()
  out.sheets = await p.evaluate(async () => {
    const was = window.near.on,
      { sheetContext } = await import('ky/src/ui/pages/printsheet.js')
    sheetContext(window.pw)
    return was && window.shown() === window.pw.pages.length
  })
  out.errors = errs
  await b.close()
  console.log(JSON.stringify(out))
})().catch(e => {
  console.log(JSON.stringify({ error: String(e).slice(0, 300) }))
  process.exit(1)
})
