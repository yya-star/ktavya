// עלון בעימוד חופשי – תבניות, מסגרות, גרירה (Moveable), עריכה בתוך המסגרת בעורך של כתביא,
// שרשרת מסגרות מקושרות, עטיפה סביב אובייקט, שכבות, ביטול, שמירה ופתיחה. העימוד התורני לא מושפע (exh).
const puppeteer = require('puppeteer-core')
const opened = require('./opened.js')
;(async () => {
  const html = process.argv[2],
    shots = process.env.SHOTS
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud30-' + Date.now()
  })
  const p = await b.newPage()
  await p.setViewport({ width: 1400, height: 1000 })
  const errs = []
  p.on('pageerror', e => errs.push(String(e)))
  await p.goto('file://' + html)
  await opened(p, 2500)
  // הבדיקה לא תלויה בברירת המחדל של מודול העלון
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.prefs.modules = { leaflet: true }
    app.savePrefs()
    app.emit('ribbon')
  })
  const ev = f => p.evaluate(f)
  // חלון "מסמך חדש"
  const r0 = await ev(async () => {
    const { runCommand } = await import('ky/src/commands.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    runCommand('new')
    await w(300)
    const d = [...document.querySelectorAll('.dlg')].at(-1)
    const out = {
      title: d.querySelector('h2').textContent,
      cats: [...d.querySelectorAll('.newdoc-cats .btn')].map(x => x.textContent)
    }
    ;[...d.querySelectorAll('.newdoc-cats .btn')][1].click()
    await w(100)
    out.leafletCards = [...d.querySelectorAll('.newdoc-card > strong')].map(x => x.textContent)
    ;[...d.querySelectorAll('.newdoc-cats .btn')][2].click()
    await w(100)
    out.adCards = [...d.querySelectorAll('.newdoc-card > strong')].map(x => x.textContent)
    ;[...d.querySelectorAll('.newdoc-cats .btn')][1].click()
    await w(100)
    ;[...d.querySelectorAll('.newdoc-card')].find(x => x.textContent.includes('עלון שבת')).click()
    await w(1500)
    const { app } = await import('ky/src/ctx.js')
    out.ribbonTab = app.prefs.ribbonTab
    out.paneShown = !app.leaflet.pane.classList.contains('hidden')
    out.editorHidden = app.instance.ws.editorPane.classList.contains('hidden')
    out.frames = document.querySelectorAll('.ly-frame').length
    out.textPieces = document.querySelectorAll('.ly-host .flow-piece').length
    return out
  })
  // בחירה וגרירה בעכבר (Moveable)
  const box = await p.evaluate(() => {
    const f = [...document.querySelectorAll('.ly-frame[data-type=image]')][0].getBoundingClientRect()
    return { x: f.x + f.width / 2, y: f.y + f.height / 2 }
  })
  await p.mouse.click(box.x, box.y)
  await new Promise(r => setTimeout(r, 400))
  const before = await ev(async () => {
    const { app } = await import('ky/src/ctx.js')
    const f = app.leaflet.frame(app.leaflet.sel)
    return f && { type: f.type, x: f.x, y: f.y, control: !!document.querySelector('.moveable-control-box') }
  })
  await p.mouse.move(box.x, box.y)
  await p.mouse.down()
  for (let i = 1; i <= 10; i++) {
    await p.mouse.move(box.x - i * 6, box.y + i * 4)
    await new Promise(r => setTimeout(r, 20))
  }
  await p.mouse.up()
  await new Promise(r => setTimeout(r, 500))
  const r1 = await ev(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { runCommand } = await import('ky/src/commands.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    const L = app.leaflet,
      out = {}
    const f = L.frame(L.sel)
    out.afterDrag = { x: f.x, y: f.y }
    runCommand('undo')
    await w(300)
    out.afterUndo = { x: L.frame(f.id).x, y: L.frame(f.id).y }
    // עטיפה: כיבוי והדלקה משנים את מיקום הטקסט
    const firstTop = () => {
      const h = document.querySelector('.ly-frame[data-type=text] .ly-host')
      return null
    }
    const mainId = app.meta.leaflet.frames.find(x => x.type === 'text' && x.cols === 2).id
    const lines = () =>
      [...document.querySelector(`.ly-frame[data-id="${mainId}"]`).querySelectorAll('.flow-piece')].length
    const exN = () => document.querySelectorAll(`.ly-frame[data-id="${mainId}"] .ly-ex`).length,
      exBefore = exN()
    L.select(f.id)
    runCommand('ly_wrap')
    await w(300)
    out.wrap = { fewerAfterOff: exN() < exBefore }
    runCommand('undo')
    await w(300)
    // שכבות
    const z0 = L.frame(f.id).z
    L.select(f.id)
    runCommand('ly_back')
    await w(200)
    out.layer = [z0, L.frame(f.id).z]
    // מסגרת טקסט חדשה + עריכה בתוכה
    runCommand('ly_text')
    await w(500)
    out.editing = !!L.editing
    out.editorInFrame = !!document.querySelector('.ly-editing .ProseMirror')
    out.hidden = document.querySelectorAll('.ProseMirror .ly-hide').length > 0
    const v = app.view
    v.dispatch(v.state.tr.insertText('שלום עולם בעלון'))
    await w(100)
    // Ctrl+A בוחר רק את הסיפור
    v.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', ctrlKey: true, bubbles: true }))
    out.selText = v.state.doc.textBetween(v.state.selection.from, v.state.selection.to, ' ')
    L.exitEdit()
    await w(400)
    const newId = app.meta.leaflet.frames.at(-1).id
    out.newFrameText = document.querySelector(`.ly-frame[data-id="${newId}"]`).textContent
    out.editorBack = app.instance.ws.paper.contains(v.dom)
    // קישור: מסגרת ב' מקבלת את המשך הטקסט
    L.select(newId)
    L.set({ h: 8 })
    await w(300)
    const v2 = app.view
    L.enterEdit(L.frame(newId))
    await w(200)
    v2.dispatch(v2.state.tr.insertText(' ' + 'מילים רבות בטקסט ארוך שממשיך הלאה. '.repeat(12)))
    L.exitEdit()
    await w(400)
    out.overflowBefore = document.querySelector(`.ly-frame[data-id="${newId}"]`).classList.contains('ly-overflow')
    L.select(newId)
    runCommand('ly_text')
    await w(300)
    L.exitEdit()
    await w(300)
    const second = app.meta.leaflet.frames.at(-1).id
    L.commit(() => {
      const s = L.frame(second)
      s.y = 200
      s.x = 20
    })
    await w(300)
    L.select(newId)
    L.startLink()
    L.finishLink(second)
    await w(400)
    out.chain = app.meta.leaflet.frames.filter(x => x.story === L.frame(newId).story).length
    out.overflowAfter = document.querySelector(`.ly-frame[data-id="${newId}"]`).classList.contains('ly-overflow')
    out.secondHasText = document.querySelector(`.ly-frame[data-id="${second}"] .flow-piece`) != null
    // תמונה
    const c = document.createElement('canvas')
    c.width = 40
    c.height = 30
    const g = c.getContext('2d')
    g.fillStyle = '#36a'
    g.fillRect(0, 0, 40, 30)
    L.setImageSrc(L.frame(f.id), c.toDataURL())
    await w(400)
    out.img = !!document.querySelector(`.ly-frame[data-id="${f.id}"] img`)
    // עמוד חדש ומחיקתו
    runCommand('ly_page_add')
    await w(300)
    out.pagesAdded = document.querySelectorAll('.ly-page').length
    runCommand('undo')
    await w(300)
    out.pagesUndo = document.querySelectorAll('.ly-page').length
    // Ctrl+Z במקלדת (לא בתוך מסגרת) – ביטול אחד בלבד
    runCommand('ly_page_add')
    await w(300)
    runCommand('ly_page_add')
    await w(300)
    L.scroller.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true, bubbles: true }))
    await w(300)
    out.pagesCtrlZ = document.querySelectorAll('.ly-page').length
    runCommand('undo') // חזרה לעמוד אחד – ההמשך כמו קודם
    await w(300)
    // שמירה ופתיחה (פורמט כתביא)
    const { serializeDoc, parseDoc } = await import('ky/src/io/storage.js').catch(() => ({}))
    out.errors = app.errors.map(e => e.msg)
    return out
  })
  if (shots) await p.screenshot({ path: shots + '/leaflet30.png' })
  const r2 = await ev(async () => {
    const { app } = await import('ky/src/ctx.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    const S = await import('ky/src/io/storage.js')
    const out = {}
    out.storageExports = Object.keys(S).filter(k => /serial|parse|pack|load|toJSON|encode|decode/i.test(k))
    out.norm = !!S.normalizeMeta(JSON.parse(JSON.stringify(app.meta))).leaflet
    const d = S.parseFile(JSON.stringify(S.serializeTab(app.tab)))
    out.roundtrip = {
      frames: d.meta.leaflet.frames.length === app.meta.leaflet.frames.length,
      blocks: d.doc.childCount === app.view.state.doc.childCount
    }
    window.print = () => {
      window.__printed = 1
    }
    app.ui.print()
    await w(300)
    const od = [...document.querySelectorAll('.dlg')].at(-1)
    out.overflowDialog = !!od && od.textContent.includes('לא ייכנס')
    ;[...(od?.querySelectorAll('.dlg-foot .btn') || [])].find(b => b.textContent === 'הדפס בכל זאת')?.click()
    for (let i = 0; i < 100 && !window.__printed; i++) await w(100)
    await w(400)
    out.print = {
      pages: document.querySelectorAll('#print-root .ly-page').length,
      printed: window.__printed,
      noHandles: !document.querySelector('#print-root .moveable-control-box')
    }
    out.storageExports = undefined
    // מעבר לחיבור תורני ובחזרה
    const { openLeaflet } = await import('ky/src/ui/leaflet/newdoc.js')
    const leafTab = app.tab
    app.file.addTab(
      app.file.makeTab(
        app.view.state.schema.nodes.doc.create(null, [app.view.state.schema.nodes.paragraph.create()]),
        (await import('ky/src/doc/model.js')).newDocMeta('ספר')
      )
    )
    await w(500)
    out.bookPaneHidden = app.leaflet.pane.classList.contains('hidden')
    out.bookEditor = !app.instance.ws.editorPane.classList.contains('hidden')
    const { switchTab } = await import('ky/src/io/fileops.js')
    switchTab(leafTab)
    await w(800)
    out.backFrames = document.querySelectorAll('.ly-frame').length
    return out
  })
  console.log(JSON.stringify({ r0, before, r1, r2 }, null, 1))
  if (errs.length) console.log('ERRORS', errs)
  await b.close()
})()
