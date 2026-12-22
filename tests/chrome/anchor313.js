// הזזת עוגן של ביאור לא משכפלת אותו: אחרי כל דרך הזזה יש בדיוק עותק אחד במסמך, וסל היתומות ריק.
// דרכים (דרך המקלדת והעכבר האמיתיים): Alt+Shift+חץ, גרירת הציון, גזירה והדבקה (Ctrl+X / Ctrl+V), גרירת טקסט מסומן שכולל ציון.
// בכתיבה רציפה ובתצוגת דפים. usage: node anchor313.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud313a-' + Date.now()
  })
  const errs = [],
    out = {}
  const p = await b.newPage()
  await p.setViewport({ width: 1300, height: 900 })
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  p.on('dialog', d => d.accept())
  await p.goto('file://' + process.argv[2])
  await w(2500)
  const count = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      let n = 0,
        txt = []
      app.view.state.doc.descendants(x => {
        if (x.type.name === 'note' && x.attrs.id === 'nX') n++
      })
      app.view.state.doc.forEach(bl => {
        let s = ''
        bl.forEach(c => {
          s += c.isText ? c.text : '[' + c.textContent + ']'
        })
        txt.push(s)
      })
      return { n, bin: (app.tab._keys.orphanKey.getState(app.view.state)?.bin || []).length, txt: txt.join(' | ') }
    })
  const setup = layout =>
    p.evaluate(async layout => {
      const { app } = await import('ky/src/ctx.js')
      const { TextSelection } = await import('prosemirror-state')
      const w = ms => new Promise(r => setTimeout(r, ms))
      app.ui.writeLayout?.(layout)
      await w(500)
      const S = app.view.state.schema,
        N = S.nodes,
        note = N.note.create({ id: 'nX', sys: 's1' }, S.text('תוכן הביאור'))
      app.view.dispatch(
        app.view.state.tr
          .replaceWith(0, app.view.state.doc.content.size, [
            N.paragraph.create({ id: 'a1' }, [S.text('אחת שתיים'), note, S.text(' שלוש ארבע.')]),
            N.paragraph.create({ id: 'a2' }, S.text('פסקה שנייה כאן ועוד מילים'))
          ])
          .setMeta(app.tab._keys.orphanKey, { set: [] })
      )
      await w(400)
      let at
      app.view.state.doc.descendants((n, pos) => {
        if (n.type.name === 'note') at = pos
      })
      app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, at + note.nodeSize)))
      app.view.focus()
      await w(100)
    }, layout)
  const markerXY = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const m = [...document.querySelectorAll('.nref[data-nid=nX]')].find(x => app.view.dom.contains(x))
      m.scrollIntoView({ block: 'center' })
      await new Promise(r => setTimeout(r, 200))
      const r = m.getBoundingClientRect()
      let tp
      app.view.state.doc.descendants((n, pos) => {
        if (n.isText && n.text.startsWith('פסקה')) tp = pos + 5
      })
      const t = app.view.coordsAtPos(tp)
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, tx: t.left - 1, ty: (t.top + t.bottom) / 2 }
    })
  const drag = async c => {
    await p.mouse.move(c.x, c.y)
    await p.mouse.down()
    for (let i = 1; i <= 12; i++) {
      await p.mouse.move(c.x + ((c.tx - c.x) * i) / 12, c.y + ((c.ty - c.y) * i) / 12)
      await w(25)
    }
    await p.mouse.up()
    await w(400)
  }
  for (const layout of ['flow', 'pages']) {
    const r = {}
    await setup(layout)
    for (let i = 0; i < 3; i++) {
      await p.keyboard.down('Alt')
      await p.keyboard.down('Shift')
      await p.keyboard.press('ArrowLeft')
      await p.keyboard.up('Shift')
      await p.keyboard.up('Alt')
      await w(120)
    }
    r.keys = await count()
    await setup(layout)
    await drag(await markerXY())
    r.dragMarker = await count()
    // גזירה והדבקה: מסמנים "שתיים[ציון]" וגוזרים, ומדביקים בפסקה השנייה
    await setup(layout)
    await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const { TextSelection } = await import('prosemirror-state')
      let at
      app.view.state.doc.descendants((n, pos) => {
        if (n.type.name === 'note') at = pos
      })
      const nn = app.view.state.doc.nodeAt(at)
      app.view.dispatch(
        app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, at - 5, at + nn.nodeSize))
      )
      app.view.focus()
    })
    await p.keyboard.down('Control')
    await p.keyboard.press('KeyX')
    await p.keyboard.up('Control')
    await w(300)
    r.afterCut = await count()
    await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const { TextSelection } = await import('prosemirror-state')
      let tp
      app.view.state.doc.descendants((n, pos) => {
        if (n.isText && n.text.startsWith('פסקה')) tp = pos + 5
      })
      app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, tp)))
      app.view.focus()
    })
    await p.keyboard.down('Control')
    await p.keyboard.press('KeyV')
    await p.keyboard.up('Control')
    await w(400)
    r.cutPaste = await count()
    // ביטול וחזרה
    await p.keyboard.down('Control')
    await p.keyboard.press('KeyZ')
    await p.keyboard.up('Control')
    await w(200)
    await p.keyboard.down('Control')
    await p.keyboard.press('KeyZ')
    await p.keyboard.up('Control')
    await w(200)
    r.undo = await count()
    await p.keyboard.down('Control')
    await p.keyboard.press('KeyY')
    await p.keyboard.up('Control')
    await w(200)
    await p.keyboard.down('Control')
    await p.keyboard.press('KeyY')
    await p.keyboard.up('Control')
    await w(200)
    r.redo = await count()
    out[layout] = r
  }
  const bad = []
  for (const [l, r] of Object.entries(out))
    for (const [k, v] of Object.entries(r)) {
      const want = k === 'afterCut' ? 0 : 1
      if (v.n !== want || v.bin !== 0) bad.push(l + '.' + k)
    }
  out.bad = bad
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  if (bad.length || errs.length) process.exitCode = 1
  await b.close()
})().catch(e => {
  console.error(e)
  process.exit(1)
})
