// ידיות Moveable צמודות למסגרת (זום, DPI, חלונית צד, גלילה), מחיקה עם אזהרה + ביטול אחד, אזהרת גלישה לפני הדפסה,
// כיתוב במפריד (טעינה/שמירה, לחיצה כפולה, ביטול), שמירה לפני סגירה, יציאה, שינוי חיצוני ב־DOCX, שחזור גיבוי של מסמך Word.
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const html = process.argv[2]
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud31-' + Date.now()
  })
  const errs = [],
    out = { handles: {} }
  const open = async dpr => {
    const p = await b.newPage()
    await p.setViewport({ width: 1300, height: 900, deviceScaleFactor: dpr })
    p.on('pageerror', e => errs.push(String(e)))
    p.on('dialog', d => d.accept())
    await p.goto('file://' + html)
    await w(2500)
    return p
  }
  // ---- ידיות ----
  for (const dpr of [1, 1.25, 1.5]) {
    const p = await open(dpr)
    out.handles[dpr] = await p.evaluate(async () => {
      const { openLeaflet } = await import('ky/src/ui/leaflet/newdoc.js')
      const { app } = await import('ky/src/ctx.js')
      const w = ms => new Promise(r => setTimeout(r, ms))
      openLeaflet('shabbat')
      await w(1500)
      const L = app.leaflet,
        bad = []
      const meas = () => {
        const fe = L.frameEl(L.sel).getBoundingClientRect()
        const ln = [...document.querySelectorAll('.moveable-control-box .moveable-line.moveable-direction')].map(x =>
          x.getBoundingClientRect()
        )
        const xs = ln.flatMap(r => [r.left, r.right]),
          ys = ln.flatMap(r => [r.top, r.bottom])
        return Math.max(
          Math.abs(Math.min(...xs) - fe.left),
          Math.abs(Math.min(...ys) - fe.top),
          Math.abs(Math.max(...xs) - fe.right),
          Math.abs(Math.max(...ys) - fe.bottom)
        )
      }
      // הידיות עוברות למסגרת בציור הבא, ובמחשב עמוס הוא מאחר
      const off = async () => {
        for (let i = 0; i < 20 && meas() > 3; i++) await w(50)
        return meas()
      }
      const ws = app.instance.ws,
        w0 = ws.outlinePane.offsetWidth
      let n = 0
      for (const z of [0.5, 1, 1.5, 2]) {
        L.setZoom(z)
        await w(250)
        for (const f of app.meta.leaflet.frames) {
          L.select(f.id)
          await w(60)
          n++
          if ((await off()) > 3) bad.push(z + ' ' + f.type)
        }
        L.scroller.scrollTop = 150
        L.scroller.scrollLeft = -80
        await w(120)
        if ((await off()) > 3) bad.push(z + ' scroll')
        ws.outlinePane.style.width = w0 + 130 + 'px'
        // שינוי רוחב החלונית מזיז את הידיות רק אחרי ציור חוזר – לחכות יותר
        await w(450)
        {
          const m = await off()
          if (m > 3)
            bad.push(
              z +
                ' side ' +
                Math.round(m) +
                ' ' +
                app.meta.leaflet.frames.at(-1).type +
                ' r' +
                (app.meta.leaflet.frames.at(-1).rot || 0)
            )
        }
        ws.outlinePane.style.width = w0 + 'px'
        await w(450)
        if ((await off()) > 3) bad.push(z + ' side back')
      }
      L.setZoom(2)
      await w(300)
      const s = L.scroller,
        reach = s.scrollWidth + 2 >= L.canvas.getBoundingClientRect().width
      L.setZoom(1)
      return { checked: n > 20, bad, fullScroll: reach }
    })
    if (dpr === 1.25) {
      // גרירה ושינוי גודל בעכבר בזום 1.3
      await p.evaluate(async () => {
        const { app } = await import('ky/src/ctx.js')
        app.leaflet.setZoom(1.3)
      })
      await w(400)
      const c = await p.evaluate(async () => {
        const { app } = await import('ky/src/ctx.js')
        const f = app.meta.leaflet.frames.find(f => f.type === 'image')
        app.leaflet.frameEl(f.id).scrollIntoView({ block: 'center' })
        await new Promise(r => setTimeout(r, 200))
        const r = app.leaflet.frameEl(f.id).getBoundingClientRect()
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: f.id, fx: f.x }
      })
      await p.mouse.click(c.x, c.y)
      await w(300)
      await p.mouse.move(c.x, c.y)
      await p.mouse.down()
      for (let i = 1; i <= 8; i++) {
        await p.mouse.move(c.x - i * 6, c.y)
        await w(20)
      }
      await p.mouse.up()
      await w(500)
      out.mouseDrag = await p.evaluate(async c => {
        const { app } = await import('ky/src/ctx.js')
        const L = app.leaflet
        const f = L.frame(c.id)
        const fe = L.frameEl(c.id).getBoundingClientRect(),
          cb = [...document.querySelectorAll('.moveable-control-box .moveable-line.moveable-direction')].map(x =>
            x.getBoundingClientRect()
          )
        return { movedMm: Math.round(c.fx - f.x), aligned: Math.abs(Math.min(...cb.map(r => r.left)) - fe.left) <= 2 }
      }, c)
    }
    await p.close()
  }
  const p = await open(1)
  out.rest = await p.evaluate(async () => {
    const { openLeaflet } = await import('ky/src/ui/leaflet/newdoc.js')
    const { app } = await import('ky/src/ctx.js')
    const { runCommand } = await import('ky/src/commands.js')
    const S = await import('ky/src/io/storage.js')
    const F = await import('ky/src/io/fileops.js')
    const w = ms => new Promise(r => setTimeout(r, ms)),
      dlg = () => [...document.querySelectorAll('.dlg')].at(-1),
      btn = t => [...(dlg()?.querySelectorAll('.dlg-foot .btn') || [])].find(b => b.textContent === t),
      res = {}
    // ---- מחיקה ----
    openLeaflet('folded')
    await w(1500)
    const L = app.leaflet,
      txt = () => app.view.state.doc.textContent.length
    const chains = {}
    for (const f of app.meta.leaflet.frames.filter(f => f.type === 'text'))
      (chains[f.story] = chains[f.story] || []).push(f.id)
    const multi = Object.values(chains).find(v => v.length > 1),
      single = Object.values(chains).find(v => v.length === 1)
    let t0 = txt()
    const pr = L.deleteFrame(multi[0])
    await w(300)
    res.chainDelete = { noDialog: !dlg(), textKept: txt() === t0, deleted: await pr }
    runCommand('undo')
    await w(300)
    res.chainUndo = app.meta.leaflet.frames.some(f => f.id === multi[0])
    t0 = txt()
    L.deleteFrame(single[0])
    await w(300)
    res.singleAsk = dlg()?.textContent.includes('מילים')
    btn('ביטול').click()
    await w(200)
    res.singleCancelKept = !!L.frame(single[0]) && txt() === t0
    L.deleteFrame(single[0])
    await w(300)
    btn('מחק עם הטקסט').click()
    await w(400)
    res.singleDeleted = !L.frame(single[0]) && txt() < t0
    runCommand('undo')
    await w(300)
    res.singleUndoAll = !!L.frame(single[0]) && txt() === t0
    // תמונה שנמחקה יוצאת מהקובץ, והביטול מחזיר אותה
    const img = app.meta.leaflet.frames.find(f => f.type === 'image')
    const c = document.createElement('canvas')
    c.width = 8
    c.height = 8
    L.setImageSrc(img, c.toDataURL())
    await w(300)
    const nImg = () => {
        let n = 0
        app.view.state.doc.descendants(x => {
          if (x.type.name === 'image') n++
        })
        return n
      },
      n1 = nImg()
    await L.deleteFrame(img.id)
    await w(300)
    res.assetPruned = nImg() === n1 - 1
    runCommand('undo')
    await w(300)
    res.assetBack = nImg() === n1
    // ---- גלישה לפני הדפסה ----
    const tf = app.meta.leaflet.frames.find(f => f.type === 'text')
    L.commit(() => {
      tf.h = 6
    })
    await w(500)
    let printed = 0
    window.print = () => {
      printed++
    }
    app.ui.print()
    await w(300)
    res.overflowDialog = dlg()?.querySelector('h2').textContent
    res.overflowItems = dlg()?.querySelectorAll('.ly-over-list li').length > 0
    btn('מעבר למסגרת').click()
    await w(300)
    res.goTo = { selected: !!L.sel, printed }
    app.ui.print()
    await w(300)
    btn('הדפס בכל זאת').click()
    await w(400)
    res.printAnyway = { printed, pages: document.querySelectorAll('#print-root .ly-page').length > 0 }
    runCommand('undo')
    await w(300)
    // ---- כיתוב במפריד ----
    F.addTab(F.makeTab(F.emptyDoc(), (await import('ky/src/doc/model.js')).newDocMeta('ספר')))
    await w(500)
    const file = JSON.parse(JSON.stringify(S.serializeTab(app.tab)))
    const long = 'סוף הפרק הראשון של ההלכות העוסקות בדיני שבת – כיתוב ארוך שגולש לשתי שורות לפחות בתצוגה'
    file.doc.content.push(
      { type: 'divider', attrs: { kind: 'diamond', caption: 'סימן ראשון' } },
      { type: 'divider', attrs: { kind: 'label', caption: long } },
      { type: 'divider', attrs: { kind: 'ornament' } },
      { type: 'paragraph', content: [{ type: 'text', text: 'אחרי' }] }
    )
    const parsed = S.parseFile(JSON.stringify(file))
    F.addTab(F.makeTab(parsed.doc, parsed.meta))
    await w(600)
    const caps = d => {
      const a = []
      d.descendants(n => {
        if (n.type.name === 'divider') a.push(n.attrs.kind + ':' + n.attrs.caption.slice(0, 10))
      })
      return a
    }
    res.dvLoaded = caps(app.view.state.doc)
    res.dvResaved = caps(S.parseFile(JSON.stringify(S.serializeTab(app.tab))).doc)
    res.dvDom = [...app.view.dom.querySelectorAll('.dvc,hr.dv')].map(
      e => e.tagName + '.' + e.className.split(' ')[1] + (e.getBoundingClientRect().height > 30 ? ' tall' : '')
    )
    res.dvText = (await import('ky/src/doc/dividers.js')).dividerText(
      app.view.state.doc.child(app.view.state.doc.childCount - 4)
    )
    return res
  })
  // לחיצה כפולה על מפריד
  const r = await p.evaluate(() => {
    const e = document.querySelector('.ProseMirror .dvc-diamond')
    e.scrollIntoView({ block: 'center' })
    const b = e.getBoundingClientRect()
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  })
  await p.mouse.click(r.x, r.y)
  await p.mouse.click(r.x, r.y, { clickCount: 2 })
  await w(500)
  out.dvEdit = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { runCommand } = await import('ky/src/commands.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    const d = [...document.querySelectorAll('.dlg')].at(-1)
    if (!d) return 'no dialog'
    const i = d.querySelector('input')
    const o = { title: d.querySelector('h2').textContent, value: i.value }
    i.value = 'סימן שני'
    i.dispatchEvent(new Event('input'))
    d.querySelector('[data-id=bars]').click()
    o.preview = d.querySelector('.dv-prev .dvc-bars')?.textContent
    d.querySelector('.dlg-foot .pri').click()
    await w(300)
    const get = () => {
      let a
      app.view.state.doc.descendants(n => {
        if (!a && n.type.name === 'divider') a = n.attrs.kind + ':' + n.attrs.caption
      })
      return a
    }
    o.after = get()
    runCommand('undo')
    await w(200)
    o.undo = get()
    return o
  })
  out.close = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const F = await import('ky/src/io/fileops.js')
    const w = ms => new Promise(r => setTimeout(r, ms)),
      dlg = () => [...document.querySelectorAll('.dlg')].at(-1),
      btn = t => [...(dlg()?.querySelectorAll('.dlg-foot .btn') || [])].find(b => b.textContent === t),
      res = {}
    const edit = () => {
      const v = app.view
      v.dispatch(v.state.tr.insertText('שינוי ', 1))
    }
    edit()
    await w(100)
    const tab = app.tab,
      n = app.tabs.length
    let pr = F.closeTab(tab)
    await w(300)
    res.ask = {
      title: dlg()?.querySelector('h2').textContent,
      buttons: [...dlg().querySelectorAll('.dlg-foot .btn')].map(b => b.textContent),
      text: dlg().textContent.includes('טיוטה')
    }
    btn('ביטול').click()
    res.cancel = { closed: await pr, open: app.tabs.includes(tab) }
    // שמירה שנכשלת (חלון הקובץ בוטל) – נשאר פתוח
    window.showSaveFilePicker = async () => {
      const e = new Error('x')
      e.name = 'AbortError'
      throw e
    }
    pr = F.closeTab(tab)
    await w(300)
    btn('שמירה').click()
    res.saveCancelled = { closed: await pr, open: app.tabs.includes(tab), dirty: tab.dirty }
    // שמירה שמצליחה
    let written = ''
    window.showSaveFilePicker = async () => ({
      name: 'test31.ktav',
      getFile: async () => new File([written], 'test31.ktav'),
      createWritable: async () => ({
        write: async d => {
          written = typeof d === 'string' ? d : await new Response(d).text()
        },
        close: async () => {}
      })
    })
    pr = F.closeTab(tab)
    await w(300)
    btn('שמירה').click()
    res.saved = { closed: await pr, open: app.tabs.includes(tab), wrote: written.includes('שינוי') }
    // סגירה בלי לשמור
    const t2 = app.tab
    edit()
    await w(100)
    pr = F.closeTab(t2)
    await w(300)
    btn('סגירה בלי לשמור').click()
    res.discard = { closed: await pr, open: app.tabs.includes(t2) }
    // יציאה: רשימת המסמכים. שניים עם שינויים נוצרים כאן, ולא תלויים בטיוטות ששוחזרו בפתיחה
    edit()
    F.addTab(F.makeTab(F.emptyDoc(), (await import('ky/src/doc/model.js')).newDocMeta('ספר שני')))
    await w(300)
    edit()
    await w(50)
    const before = app.tabs.filter(t => t.dirty).length
    pr = F.exitApp()
    await w(300)
    res.exit = {
      title: dlg()?.querySelector('h2').textContent,
      items: dlg()?.querySelectorAll('li').length === before,
      buttons: [...dlg().querySelectorAll('.dlg-foot .btn')].map(b => b.textContent)
    }
    btn('ביטול').click()
    res.exit.cancelled = (await pr) === false
    // beforeunload מבקש אישור כשיש שינויים
    const ev = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(ev)
    res.beforeunloadAsks = ev.defaultPrevented
    return res
  })
  // ---- DOCX: שינוי חיצוני + שחזור גיבוי ----
  const fix = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/wordstyles.docx')).toString('base64')
  out.word = await p.evaluate(async fix => {
    const { app } = await import('ky/src/ctx.js')
    const F = await import('ky/src/io/fileops.js')
    const S = await import('ky/src/io/storage.js')
    const w = ms => new Promise(r => setTimeout(r, ms)),
      dlg = () => [...document.querySelectorAll('.dlg')].at(-1),
      btn = t => [...(dlg()?.querySelectorAll('.dlg-foot .btn') || [])].find(b => b.textContent === t),
      res = {}
    const bytes = Uint8Array.from(atob(fix), c => c.charCodeAt(0))
    let disk = { bytes, lm: 1000 },
      writes = 0
    const handle = {
      name: 'wordstyles.docx',
      getFile: async () => {
        const f = new File([disk.bytes], 'wordstyles.docx', { lastModified: disk.lm })
        return f
      },
      createWritable: async () => ({
        write: async b => {
          disk = { bytes: new Uint8Array(await b.arrayBuffer()), lm: disk.lm + 1 }
          writes++
        },
        close: async () => {}
      })
    }
    await F.openWord(await handle.getFile(), handle)
    await w(1200)
    const v = app.view
    v.dispatch(v.state.tr.insertText('א', 2))
    await w(100)
    await F.save()
    res.normalSave = writes === 1
    disk = { bytes: disk.bytes, lm: disk.lm + 500 }
    v.dispatch(v.state.tr.insertText('ב', 2))
    await w(100)
    window.showSaveFilePicker = async () => {
      const e = new Error('x')
      e.name = 'AbortError'
      throw e
    }
    let pr = F.save()
    await w(300)
    res.externalAsk = dlg()?.querySelector('h2').textContent
    res.choices = [...dlg().querySelectorAll('.dlg-foot .btn')].map(b => b.textContent)
    btn('ביטול').click()
    await pr
    res.notOverwritten = writes === 1
    pr = F.save()
    await w(300)
    btn('דריסה בכל זאת').click()
    await pr
    res.overwritten = writes === 2
    // גיבוי ושחזור: מסמך Word נשאר עם החבילה שלו
    const json = JSON.stringify(S.serializeTab(app.tab, app.view.state))
    const backup = JSON.stringify({ format: 'ktav-library', version: 1, date: 'x', books: [{ json, versions: [] }] })
    const oc = HTMLInputElement.prototype.click
    HTMLInputElement.prototype.click = function () {
      if (this.type === 'file') {
        const dt = new DataTransfer()
        dt.items.add(new File([backup], 'b.kybackup'))
        this.files = dt.files
        this.onchange()
      } else oc.call(this)
    }
    const A = await import('ky/src/io/archive.js')
    pr = A.restore()
    await w(400)
    btn('שחזור')?.click()
    await pr
    await w(800)
    HTMLInputElement.prototype.click = oc
    const t = app.tabs.at(-1)
    res.restored = { title: t.meta.title.includes('שחזור'), word: !!t.meta.word, pkg: !!t.wordPkg, file: t.wordFile }
    return res
  }, fix)
  console.log(JSON.stringify(out, null, 1))
  if (errs.length) console.log('ERRORS', errs)
  await b.close()
})()
