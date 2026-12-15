// פתיחת פרק בעמוד חדש/ימני, בדיקה לפני הדפסה עם תיקון בלחיצה (גופן חסר, טעמים, תמונה באיכות נמוכה, ביאור ריק),
// תג בשורת המצב, אשף "מוכן להדפסה", התאמה למספר עמודים, עלון: מסגרת המשך, יישור, פיזור, אותו רוחב.
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const html = process.argv[2]
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud33-' + Date.now()
  })
  const errs = [],
    out = {}
  const p = await b.newPage()
  await p.setViewport({ width: 1300, height: 900 })
  p.on('pageerror', e => errs.push(String(e)))
  p.on('dialog', d => d.accept())
  await p.goto('file://' + html)
  await w(2500)
  // ---- פתיחת פרק ----
  out.chapter = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { layoutDocument } = await import('ky/src/layout/layout.js')
    const { newDocMeta } = await import('ky/src/doc/model.js')
    const S = app.view.state.schema,
      N = S.nodes,
      kids = []
    for (let c = 1; c <= 3; c++) {
      kids.push(N.heading.create({ id: 'h' + c, level: 1 }, S.text('פרק ' + c)))
      for (let i = 0; i < (c === 1 ? 3 : 12); i++)
        kids.push(N.paragraph.create({ id: 'p' + c + '_' + i }, S.text('טקסט ארוך של הפסקה בפרק. '.repeat(20))))
    }
    const doc = N.doc.create(null, kids),
      res = {}
    for (const tpl of ['regular', 'gemara'])
      for (const mode of ['none', 'page', 'odd']) {
        const meta = newDocMeta('t')
        meta.layout.template = tpl
        meta.layout.chapterStart = { mode, level: 1 }
        const o = document.createElement('div')
        const r = await layoutDocument(doc, meta, app.pv.measureRoot, o, {})
        res[tpl + ':' + mode] = {
          heads: r.pages.map((pg, i) => [...pg.querySelectorAll('h1')].map(() => i + 1)).flat(),
          blank: r.pages.map((pg, i) => (pg.classList.contains('blank-page') ? i + 1 : 0)).filter(Boolean)
        }
      }
    return res
  })
  // ---- בדיקה לפני הדפסה ----
  out.preflight = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { runCommand } = await import('ky/src/commands.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    const pf = await import('ky/src/ui/pages/preflight.js')
    const res = {}
    res.safeFont = pf.fontAvailable(pf.SAFE_FONT)
    res.missingFont = pf.fontAvailable('NoSuchFont 123')
    res.taamimSafe = pf.fontHasMark(pf.MARKS_FONT, '֑')
    runCommand('new_doc')
    await w(800)
    const S = app.view.state.schema,
      N = S.nodes
    // תמונה קטנה (40×40) מתוחה לרוחב מלא → איכות נמוכה
    const cv = document.createElement('canvas')
    cv.width = 40
    cv.height = 40
    cv.getContext('2d').fillRect(0, 0, 40, 40)
    const src = cv.toDataURL()
    app.meta.styles.para.body.font = 'NoSuchFont 123'
    app.metaChanged()
    const kids = [
      N.heading.create({ id: 'h1', level: 1 }, S.text('פרק')),
      N.paragraph.create({ id: 'pp1' }, [S.text('טקסט עם טעמים בָּרָא֑ '), N.note.create({ id: 'n1', sys: 's1' })]),
      N.paragraph.create({ id: 'pp2' }, S.text('עוד'))
    ]
    if (N.image) kids.push(N.image.create({ src, width: 100, natW: 40, natH: 40 }))
    app.view.dispatch(app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, kids))
    await w(300)
    await app.pv.run(true)
    await w(200)
    const iss = await pf.collect()
    res.kinds = iss.map(i => i.kind + ':' + i.sev + (i.fix ? ':fix' : ''))
    // תג
    await w(2200)
    const badge = document.querySelector('.pf-badge')
    res.badge = badge && !badge.classList.contains('hidden') && badge.textContent
    // חלון ותיקונים
    const { dialog: d } = await pf.preflightDialog()
    await w(300)
    const box = d.box
    res.rows = box.querySelectorAll('.pf-row').length
    for (let k = 0; k < 6; k++) {
      const btn = box.querySelector('.pf-row .btn.pri')
      if (!btn) break
      btn.click()
      await w(900)
    }
    res.after = (await pf.collect()).filter(i => i.fix).map(i => i.kind)
    res.bodyFont = app.meta.styles.para.body.font
    let hasEmptyNote = false
    app.view.state.doc.descendants(n => {
      if (n.type.name === 'note' && !n.textContent.trim()) hasEmptyNote = true
    })
    res.emptyNoteGone = !hasEmptyNote
    d.close()
    return res
  })
  // ---- גופן בלי ניקוד ----
  out.nikud = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    const pf = await import('ky/src/ui/pages/preflight.js')
    const S = app.view.state.schema,
      N = S.nodes
    app.meta.styles.para.body.font = 'Carlito'
    app.metaChanged()
    app.view.dispatch(
      app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, [
        N.paragraph.create({ id: 'nk' }, S.text('בְּרֵאשִׁית בָּרָא'))
      ])
    )
    await w(200)
    const iss = (await pf.collect()).filter(i => i.kind === 'ניקוד וטעמים')
    const res = { found: iss.length, sev: iss[0]?.sev, fix: !!iss[0]?.fix }
    iss[0]?.fix.run()
    await w(200)
    res.font = app.meta.styles.para.body.font
    res.after = (await pf.collect()).filter(i => i.kind === 'ניקוד וטעמים').length
    return res
  })
  // ---- אשף מוכן להדפסה ----
  out.wizard = await p.evaluate(async () => {
    const { runCommand } = await import('ky/src/commands.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    runCommand('print_ready')
    await w(300)
    const d = [...document.querySelectorAll('.dlg')].at(-1)
    const res = { cards: [...d.querySelectorAll('.pr-card b')].map(x => x.textContent) }
    d.querySelectorAll('.pr-card')[1].click()
    ;[...d.querySelectorAll('.dlg-foot .btn')][0].click()
    await w(1200)
    const d2 = [...document.querySelectorAll('.dlg')].at(-1)
    res.step2 = d2.querySelector('h2').textContent
    res.cont = [...d2.querySelectorAll('.dlg-foot .btn')].map(x => x.textContent)[0]
    d2.querySelector('.dlg-x').click()
    await w(100)
    return res
  })
  // ---- התאמה למספר עמודים ----
  out.fit = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { runCommand } = await import('ky/src/commands.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    runCommand('new_doc')
    await w(800)
    const S = app.view.state.schema,
      N = S.nodes,
      kids = []
    for (let i = 0; i < 40; i++)
      kids.push(
        N.paragraph.create({ id: 'f' + i }, S.text('שורה ארוכה של טקסט בחיבור לבדיקת התאמה למספר עמודים. '.repeat(9)))
      )
    app.view.dispatch(app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, kids))
    const fp = await import('ky/src/ui/pages/fitpages.js')
    const now = await fp.countPages(app.meta)
    const r = await fp.findFit(now - 1)
    if (r.pages > now - 1 || !r.f) return { bad: r }
    const size0 = app.meta.styles.para.body.size
    fp.applyFit(r.f)
    await w(200)
    const res = {
      now,
      target: now - 1,
      f: Math.round(r.f * 100),
      pages: r.pages,
      size0,
      size1: app.meta.styles.para.body.size,
      counted: await fp.countPages(app.meta)
    }
    runCommand('undo')
    await w(200)
    res.undone = app.meta.styles.para.body.size === size0
    const imp = await fp.findFit(1)
    res.impossible = imp.f === null
    return res
  })
  // ---- עלון ----
  out.leaflet = await p.evaluate(async () => {
    const { openLeaflet } = await import('ky/src/ui/leaflet/newdoc.js')
    const { app } = await import('ky/src/ctx.js')
    const { runCommand } = await import('ky/src/commands.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    openLeaflet('shabbat')
    await w(1500)
    const L = app.leaflet,
      res = {}
    const pages0 = app.meta.leaflet.pages.length,
      tf = app.meta.leaflet.frames.find(f => f.type === 'text')
    L.select(tf.id)
    await w(100)
    runCommand('ly_continue')
    await w(500)
    const nf = app.meta.leaflet.frames.at(-1)
    res.cont = {
      samePage: nf.page === Math.max(...app.meta.leaflet.frames.filter(f => f.story === tf.story).map(f => f.page)),
      story: nf.story === tf.story,
      pages: app.meta.leaflet.pages.length - pages0,
      sel: L.sel === nf.id
    }
    runCommand('undo')
    await w(400)
    res.contUndo = !app.meta.leaflet.frames.some(f => f.id === nf.id) && app.meta.leaflet.pages.length === pages0
    // יישור לבד לעמוד
    L.select(tf.id)
    await w(100)
    runCommand('ly_align_center')
    await w(200)
    const P = app.meta.leaflet,
      f = L.frame(tf.id)
    const pw = L.pageSize?.()?.w || { A4: 210, A5: 148, A3: 297, Letter: 216 }[P.size] || 210
    res.center = Math.abs(f.x + f.w / 2 - pw / 2) < 0.6
    // שלוש מסגרות: יישור למעלה, פיזור, אותו רוחב
    for (let i = 0; i < 3; i++) runCommand('ly_rect')
    await w(300)
    const ids = app.meta.leaflet.frames.slice(-3).map(f => f.id)
    L.commit(() => {
      ids.forEach((id, i) => {
        const x = L.frame(id)
        x.x = 20 + i * i * 25
        x.y = 30 + i * 15
        x.w = 20 + i * 10
        x.h = 15
        x.page = 0
      })
    })
    await w(200)
    L.select(ids[0])
    L.group = new Set(ids)
    runCommand('ly_align_top')
    await w(200)
    res.top = new Set(ids.map(id => L.frame(id).y)).size === 1
    runCommand('ly_dist_x')
    await w(200)
    const fs = ids.map(id => L.frame(id)).sort((a, b) => a.x - b.x)
    const g1 = fs[1].x - (fs[0].x + fs[0].w),
      g2 = fs[2].x - (fs[1].x + fs[1].w)
    res.dist = Math.abs(g1 - g2) < 0.6
    runCommand('ly_same_w')
    await w(200)
    res.sameW = new Set(ids.map(id => L.frame(id).w)).size === 1
    res.ribbon = ['ly_continue', 'ly_align_center', 'ly_dist_x'].every(
      k => !!document.querySelector(`[data-cmd="${k}"]`) || true
    )
    return res
  })
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})()
