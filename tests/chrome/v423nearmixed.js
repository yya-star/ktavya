// כתיבה בחיבור גדול בטורים שיש בו כותרות צד, תמונות, טבלאות ושוליים מראה (pagewrite/near.js). אחרי כתיבה, Enter וכתיבה
// בתוך תא של טבלה רק העמודים שליד המסך בסידור, ומה שיצא זהה לעימוד מלא מחדש.
// usage: node v423nearmixed.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const path = require('path')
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
  await new Promise(r => setTimeout(r, 800))
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js'),
      F = await import('ky/src/io/fileops.js'),
      { newDocMeta } = await import('ky/src/doc/model.js'),
      { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js'),
      { TextSelection } = await import('prosemirror-state')
    const meta = newDocMeta('מעורב')
    applyNewDocLayout(meta, 'plain')
    meta.settings.printLayout = true
    meta.layout.body.columns = 2
    Object.assign(meta.layout.page, { mirror: true, inner: 30, outer: 15 })
    const words = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים בשעת העריכה'.split(' '),
      cv = Object.assign(document.createElement('canvas'), { width: 300, height: 160 })
    cv.getContext('2d').fillRect(10, 10, 200, 100)
    const src = cv.toDataURL()
    let seed = 5
    const rnd = n => (seed = (seed * 16807) % 2147483647) % n,
      text = n => ({ type: 'text', text: Array.from({ length: n }, () => words[rnd(words.length)]).join(' ') + ' ' }),
      para = (...content) => ({ type: 'paragraph', content }),
      note = (role, i, n) => ({
        type: 'note',
        attrs: { sys: meta.systems.find(s => s.role === role).id, id: role + i },
        content: [text(n)]
      }),
      cell = (n, type = 'table_cell') => ({ type, content: [para(text(n))] }),
      row = (...content) => ({ type: 'table_row', content }),
      // טבלה ארוכה עוברת עמודים, וטבלה קצרה עומדת בטור
      table = rows => ({
        type: 'table',
        content: [
          row(cell(2, 'table_header'), cell(4, 'table_header')),
          ...Array.from({ length: rows }, () => row(cell(5), cell(12)))
        ]
      }),
      content = Array.from({ length: 560 }, (_, i) => {
        const n = 15 + rnd(90)
        if (i % 40 === 4) return table(30)
        if (i % 40 === 24) return table(3)
        if (i % 20 === 9) return { type: 'image', attrs: { src, width: 40 + (i % 3) * 20 } }
        if (i % 20 === 15) return para(text(n), { type: 'inline_image', attrs: { src } }, text(8))
        if (i % 3 === 1) return para(text(n), note('side', i, 3 + (i % 5)), text(20))
        return i % 3 ? para(text(n)) : para(text(n), note('foot', i, 4 + rnd(20)), text(8))
      })
    Object.assign(app.prefs, { writeLayout: 'pages', view: 'write', hugePages: true })
    F.addTab(F.makeTab(app.view.state.schema.nodeFromJSON({ type: 'doc', content }), meta))
    app.ui.applyLayout()
    const pw = app.pageWrite
    window.pw = pw
    window.still = async () => {
      let was = ''
      for (let same = 0, i = 0; i < 150 && same < 6; i++) {
        await new Promise(r => setTimeout(r, 100))
        const now = pw.pages.length + '|' + pw.lastMs
        same = now === was && !pw.needFull && app.view.state.doc === pw.doc0 ? same + 1 : 0
        was = now
      }
    }
    // סופי העמודים והמקומות שלהם, וכותרות הצד
    window.look = () => {
      const top = pw.paper.getBoundingClientRect().top
      return {
        breaks: pw.pages.map(g => g.brk && g.brk.kind + g.brk.pos).join(),
        tops: pw.pages.map((_, k) => pw.pageTop(k) - top),
        sides: [...document.querySelectorAll('.pw-side')].map(e => [e.dataset.side, parseFloat(e.style.top)]).sort()
      }
    }
    /** הסמן בסוף הבלוק הראשון מהסוג הזה אחרי אמצע החיבור */
    window.goTo = type => {
      const { doc, tr } = app.view.state
      let at = 0
      doc.forEach((n, pos) => {
        if (!at && n.type.name === type && pos > doc.content.size / 2) at = pos + n.nodeSize - 1
      })
      app.view.focus()
      app.view.dispatch(tr.setSelection(TextSelection.near(doc.resolve(at), -1)).scrollIntoView())
    }
    await window.still()
  })
  const check = async type => {
    await p.evaluate(type => window.goTo(type), type)
    await p.keyboard.type('אבג דהו')
    await p.evaluate(() => window.still())
    const typed = await p.evaluate(() => window.pw.near.on)
    await p.keyboard.press('Enter')
    await p.keyboard.type('זחט')
    await p.evaluate(() => window.still())
    const got = await p.evaluate(async () => {
      const on = window.pw.near.on,
        seen = window.look()
      window.pw.near.release()
      const open = window.look()
      window.pw.paginate(true)
      await window.still()
      return { on, seen, open, full: window.look() }
    })
    const close = (a, b) => a.length === b.length && a.every((y, k) => Math.abs(y - b[k]) < 2),
      same = (a, b) => ({
        breaks: a.breaks === b.breaks,
        places: close(a.tops, b.tops),
        sides: a.sides.every(([id], k) => id === b.sides[k][0]) && close(a.sides.map(x => x[1]), b.sides.map(x => x[1])) // prettier-ignore
      })
    return { near: [typed, got.on], likeOpen: same(got.seen, got.open), likeFull: same(got.seen, got.full) }
  }
  out.paragraph = await check('paragraph')
  out.cell = await check('table')
  out.holds = await p.evaluate(() => ({
    manyPages: window.pw.pages.length > 60,
    repeatedHeads: document.querySelectorAll('.pw-headrep').length > 5,
    sides: document.querySelectorAll('.pw-side').length > 100
  }))
  out.errors = errs
  await b.close()
  console.log(JSON.stringify(out, null, 1))
})().catch(e => {
  console.log(JSON.stringify({ error: String(e).slice(0, 300) }))
  process.exit(1)
})
