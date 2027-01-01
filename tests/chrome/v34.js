// הזזת ציון (Alt+Shift+חץ, גרירה; הביאור עובר איתו, ביטול אחד), גזירה והדבקה שומרת מזהה, יישור ביאורים לפי מדור,
// כותרות צד: זוגי/אי־זוגי, מראה, עיצוב ידני לכותרת אחת, טקסט במפריד, ספר קלאסי (ביאורים בשני טורים), טורי גוף → טורי ביאורים.
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const html = process.argv[2]
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud34-' + Date.now()
  })
  const errs = [],
    out = {}
  const p = await b.newPage()
  await p.setViewport({ width: 1300, height: 900 })
  p.on('pageerror', e => errs.push(String(e)))
  p.on('dialog', d => d.accept())
  await p.goto('file://' + html)
  await w(2500)
  for (const layout of ['flow', 'pages']) {
    out['keys_' + layout] = await p.evaluate(async layout => {
      const { app } = await import('ky/src/ctx.js')
      const { runCommand } = await import('ky/src/commands.js')
      const { TextSelection } = await import('prosemirror-state')
      const w = ms => new Promise(r => setTimeout(r, ms))
      app.ui.writeLayout?.(layout)
      await w(600)
      const S = app.view.state.schema,
        N = S.nodes,
        note = N.note.create({ id: 'nX', sys: 's1' }, S.text('תוכן'))
      app.view.dispatch(
        app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, [
          N.paragraph.create({ id: 'a1' }, [S.text('אחת שתיים'), note, S.text(' שלוש ארבע.')]),
          N.paragraph.create({ id: 'a2' }, S.text('פסקה שנייה כאן'))
        ])
      )
      await w(300)
      const txt = () => {
        let o = []
        app.view.state.doc.forEach(bl => {
          let s = ''
          bl.forEach(c => {
            s += c.isText ? c.text : '[' + c.textContent + ']'
          })
          o.push(s)
        })
        return o.join(' | ')
      }
      let at
      app.view.state.doc.descendants((n, pos) => {
        if (n.type.name === 'note') at = pos
      })
      app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, at + note.nodeSize)))
      app.view.focus()
      const r = []
      for (const c of [
        'marker_fwd',
        'marker_fwd',
        'marker_fwd',
        'marker_back',
        'marker_back',
        'marker_back',
        'marker_back'
      ]) {
        runCommand(c)
        await w(80)
        r.push(txt())
      }
      runCommand('undo')
      await w(100)
      r.push('undo: ' + txt())
      r.push('bin: ' + (app.tab._keys?.orphanKey?.getState(app.view.state)?.bin.length || 0))
      return r
    }, layout)
    const c = await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const m = [...document.querySelectorAll('.nref[data-nid=nX]')].find(x => app.view.dom.contains(x))
      m.scrollIntoView({ block: 'center' })
      await new Promise(r => setTimeout(r, 200))
      const r = m.getBoundingClientRect()
      let tp
      app.view.state.doc.descendants((n, pos) => {
        if (n.isText && n.text.startsWith('פסקה')) tp = pos + 4
      })
      const t = app.view.coordsAtPos(tp)
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, tx: t.left - 1, ty: (t.top + t.bottom) / 2 }
    })
    await p.mouse.move(c.x, c.y)
    await p.mouse.down()
    for (let i = 1; i <= 10; i++) {
      await p.mouse.move(c.x + ((c.tx - c.x) * i) / 10, c.y + ((c.ty - c.y) * i) / 10)
      await w(20)
    }
    await p.mouse.up()
    await w(300)
    out['drag_' + layout] = await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      let o = []
      app.view.state.doc.forEach(bl => {
        let s = ''
        bl.forEach(c => {
          s += c.isText ? c.text : '[' + c.textContent + ']'
        })
        o.push(s)
      })
      return o.join(' | ')
    })
    // לחיצה רגילה עדיין פותחת את הביאור
    const c2 = await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const m = [...document.querySelectorAll('.nref[data-nid=nX]')].find(x => app.view.dom.contains(x))
      const r = m.getBoundingClientRect()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    })
    await p.mouse.click(c2.x, c2.y)
    await w(500)
    out['click_' + layout] = await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      return app.activeInner?.node?.attrs.id || app.pageWrite?.live?.node?.attrs.id || null
    })
    await p.keyboard.press('Escape')
    await w(200)
  }
  out.rest = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { layoutDocument } = await import('ky/src/layout/layout.js')
    const { PasteFilters } = await import('ky/src/editor/paste.js')
    const { Slice, Fragment } = await import('prosemirror-model')
    const w = ms => new Promise(r => setTimeout(r, ms))
    const res = {}
    app.ui.writeLayout?.('flow')
    await w(400)
    const S = app.view.state.schema,
      N = S.nodes
    // גזירה והדבקה: מזהה נשמר כשהביאור כבר לא במסמך; בהעתקה – מזהה חדש
    const note = N.note.create({ id: 'keep1', sys: 's1' }, S.text('x'))
    const sl = new Slice(Fragment.from(note), 0, 0)
    const ids = s => {
      const o = []
      s.content.descendants(n => {
        if (n.type.name === 'note') o.push(n.attrs.id)
      })
      return o
    }
    res.cutPaste = ids(PasteFilters.regenIds(sl, N.doc.create(null, [N.paragraph.create()])))[0] === 'keep1'
    res.copyPaste =
      ids(PasteFilters.regenIds(sl, N.doc.create(null, [N.paragraph.create(null, [note])])))[0] !== 'keep1'
    // יישור ביאורים לפי מדור
    const side = app.meta.systems.find(s => s.role === 'side').id,
      kids = []
    for (let i = 0; i < 14; i++)
      kids.push(
        N.paragraph.create({ id: 'q' + i }, [
          N.note.create(
            { id: 'sh' + i, sys: side, look: i === 3 ? { color: '#2d5b8a', size: 14 } : null },
            S.text('כותרת ' + i)
          ),
          S.text('טקסט ארוך של פסקה. '.repeat(45)),
          N.note.create({ id: 'f' + i, sys: 's1' }, S.text('ביאור '.repeat(20)))
        ])
      )
    app.view.dispatch(app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, kids))
    await w(300)
    // העימוד לפי התבנית – לא "עימוד בסיסי" של חיבור חדש
    delete app.meta.settings.plPaginate
    const lay = async () => {
      const o = document.createElement('div')
      document.body.append(o)
      const r = await layoutDocument(app.view.state.doc, app.meta, app.pv.measureRoot, o, {})
      setTimeout(() => o.remove(), 0)
      return r
    }
    const x1 = app.meta.layout.sections.find(s => s.systems.includes('s1'))
    x1.align = 'left'
    let r = await lay()
    res.noteAlign = getComputedStyle(r.pages[0].querySelector('.flow-note[data-nid=f0]')).textAlign
    delete x1.align
    // כותרות צד
    const sides = r =>
      r.pages.map((pg, i) => {
        const m = pg.querySelector('.flow-margin')
        return (
          i +
          1 +
          ':' +
          m?.dataset.side +
          ':' +
          [...m.querySelectorAll('.side-note')]
            .map(e => (e.style.color || '-') + '/' + [...e.classList].filter(c => c.startsWith('sh-')).join(''))
            .join(',')
        )
      })
    res.sideBase = sides(await lay())
    const st = app.meta.settings
    st.sideHead = { ...(st.sideHead || {}), side: 'right', mirror: true }
    st.sideHeadEven = { look: 'box', color: '#8a1c1c' }
    res.sideVar = sides(await lay())
    delete st.sideHeadEven
    st.sideHead.mirror = false
    // דיאלוג: עיצוב לכותרת אחת + ביטול
    const { sideHeadsDialog } = await import('ky/src/ui/notes/sideheads.js')
    sideHeadsDialog('side', { noteId: 'sh2' })
    await w(200)
    const d = [...document.querySelectorAll('.dlg')].at(-1)
    const sc = d.querySelector('select[aria-label="על מה להחיל"]')
    res.scopes = [...sc.options].map(o => o.value)
    sc.value = 'note'
    sc.dispatchEvent(new Event('change'))
    await w(100)
    const lk = d.querySelector('select[aria-label="צורת כותרות הצד"]')
    lk.value = 'box'
    lk.dispatchEvent(new Event('change'))
    await w(100)
    const look = id => {
      let l
      app.view.state.doc.descendants(n => {
        if (n.attrs?.id === id) l = n.attrs.look
      })
      return l
    }
    res.noteLook = look('sh2')
    res.globalLook = app.meta.settings.sideHead.look || 'plain'
    ;[...d.querySelectorAll('.dlg-foot .btn')].find(b => b.textContent === 'ביטול').click()
    await w(200)
    res.cancelled = look('sh2') === null
    // טקסט במפריד
    app.meta.systems.find(s => s.id === 's1').sepLabel = 'name'
    r = await lay()
    res.sepLabel = [...r.pages[0].querySelectorAll('.sep-label .sep-text')].map(e => e.textContent)
    delete app.meta.systems.find(s => s.id === 's1').sepLabel
    // ספר קלאסי
    const M = await import('ky/src/doc/model.js')
    const meta = M.newDocMeta('t')
    M.applyBookPreset(meta, 'classic')
    res.classic = {
      tpl: meta.layout.template,
      cols: meta.layout.sections.filter(s => s.position === 'bottom').map(s => s.columns)
    }
    const save = app.meta
    app.tab.meta = meta
    r = await lay()
    res.classic.lefts = new Set(
      [...r.pages[0].querySelectorAll('.flow-notesbox .flow-note')].map(e => Math.round(e.getBoundingClientRect().left))
    ).size
    app.tab.meta = save
    // טורי גוף → טורי ביאורים
    const m2 = M.newDocMeta('t2')
    M.switchTemplate(m2, 'regular')
    M.setBottomColumns(m2, 2)
    res.follow = m2.layout.sections.filter(s => s.position === 'bottom').map(s => s.columns)
    m2.layout.sections[0].colsManual = true
    M.setBottomColumns(m2, 1)
    res.followManual = m2.layout.sections.filter(s => s.position === 'bottom').map(s => s.columns)
    // גלריה
    const { runCommand } = await import('ky/src/commands.js')
    runCommand('new')
    await w(300)
    res.gallery = [...document.querySelectorAll('.dlg .newdoc-card > strong')].map(x => x.textContent)
    ;[...document.querySelectorAll('.dlg')].at(-1).querySelector('.dlg-x').click()
    return res
  })
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})()
