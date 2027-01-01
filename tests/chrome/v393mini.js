// סרגל צף (ui/minibar), בחירת שורה בשוליים, בחירת משפט ולחיצה ימנית – עם עכבר ומקלדת אמיתיים
const puppeteer = require('puppeteer-core')
const opened = require('./opened.js')
;(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms))
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true
  })
  const p = await b.newPage()
  const errors = []
  p.on('pageerror', e => errors.push(String(e)))
  await p.setViewport({ width: 1366, height: 800 })
  await p.evaluateOnNewDocument(() => {
    if (!localStorage.getItem('ktav-studio-prefs'))
      localStorage.setItem('ktav-studio-prefs', JSON.stringify({ startScreen: false }))
  })
  await p.goto(require('url').pathToFileURL(require('path').resolve(process.argv[2])).href)
  await opened(p)
  const fresh = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const { runCommand } = await import('ky/src/commands.js')
      window.A = app
      window.R = runCommand
      await app.file.newDoc('plain')
      await new Promise(r => setTimeout(r, 400))
      const v = app.view,
        s = v.state.schema,
        T = (t, m) => s.text(t, m),
        P = (...c) => s.nodes.paragraph.create(null, c),
        cell = t => s.nodes.table_cell.create(null, P(T(t))),
        row = (...t) => s.nodes.table_row.create(null, t.map(cell)),
        long = 'משפט ראשון בפסקה הזאת. ומשפט שני, קצת ארוך יותר? '
      const cv = Object.assign(document.createElement('canvas'), { width: 200, height: 60 })
      cv.getContext('2d').fillRect(0, 0, 200, 60)
      const link = s.marks.link.create({ href: 'https://example.com' })
      v.dispatch(
        v.state.tr.replaceWith(0, v.state.doc.content.size, [
          P(T(long.repeat(5))),
          P(T(long.repeat(5))),
          P(T('פסקה עם '), T('קישור לאתר', [link]), T(' באמצע שלה, ועוד מילים אחריו.')),
          s.nodes.table.create(null, [row('תא אחד', 'תא שני', 'תא שלישי'), row('תא רביעי', 'תא חמישי', 'תא שישי')]),
          s.nodes.image.create({ src: cv.toDataURL(), width: 30 }),
          P(T('פסקה אחרונה'))
        ])
      )
      v.focus()
      await new Promise(r => setTimeout(r, 900))
    })
  await fresh()

  // ----- כלים -----
  /** נקודה על המסך של מקום at בפסקה i של הגוף */
  const at = (i, n) =>
    p.evaluate(
      (i, n) => {
        const blocks = []
        A.view.state.doc.descendants((x, pos) => {
          if (x.isTextblock) blocks.push(pos)
          return !x.isTextblock
        })
        const c = A.view.coordsAtPos(blocks[i] + 1 + n)
        return { x: c.left, y: (c.top + c.bottom) / 2 }
      },
      i,
      n
    )
  const drag = async (a, z, hold) => {
    await p.mouse.move(a.x, a.y)
    await p.mouse.down()
    await p.mouse.move((a.x + z.x) / 2, (a.y + z.y) / 2, { steps: 4 })
    await p.mouse.move(z.x, z.y, { steps: 4 })
    const seen = hold ? await w(400).then(shown) : null
    await p.mouse.up()
    await w(450)
    return seen
  }
  const shown = () => p.evaluate(() => !!document.querySelector('.minibar'))
  const away = async () => {
    if (await shown()) await p.keyboard.press('Escape')
    await w(100)
  }
  const buttons = () =>
    p.evaluate(() =>
      [...document.querySelectorAll('.minibar .mb-row')].map(row =>
        [...row.querySelectorAll('[data-cmd], [data-k], [data-paint], .has-menu')]
          .map(x => x.dataset.cmd || x.dataset.k || x.dataset.paint || x.textContent.trim())
          .join(' ')
      )
    )
  const press = async sel => {
    // במחשב עמוס הסרגל מופיע אחרי ההמתנה הקבועה שלפני הלחיצה
    await p.waitForSelector('.minibar ' + sel, { timeout: 5000 })
    await p.click('.minibar ' + sel)
    await w(250)
  }
  const selected = () =>
    p.evaluate(() => {
      const { selection: s, doc } = A.view.state
      if (s.$anchorCell) return 'תאים: ' + s.ranges.length
      return s.node ? 'צומת: ' + s.node.type.name : doc.textBetween(s.from, s.to, '|')
    })
  const marks = () =>
    p.evaluate(() => {
      const { state } = A.activeView(),
        out = new Set()
      state.doc.nodesBetween(state.selection.from, state.selection.to, n => {
        if (n.isText && n.text.trim()) n.marks.forEach(m => out.add(m.type.name + (m.attrs.pt || m.attrs.family || '')))
      })
      return [...out].sort()
    })
  /** האם הסרגל מסתיר משהו מהטקסט המסומן */
  const covers = () =>
    p.evaluate(() => {
      const b = document.querySelector('.minibar').getBoundingClientRect()
      return [...getSelection().getRangeAt(0).getClientRects()].some(
        r => r.width && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top
      )
    })
  const right = async (q, wait = 450) => {
    await p.mouse.click(q.x, q.y, { button: 'right' })
    await w(wait)
  }
  const menuRows = () =>
    p.evaluate(() => [...document.querySelectorAll('.menu .mi')].map(x => x.querySelector('.mi-label').textContent))
  const out = {}

  // ----- הופעה אחרי סימון בעכבר -----
  const first = (out.select = {})
  first.whileDragging = await drag(await at(0, 6), await at(0, 22), true)
  first.after = await shown()
  first.rows = await buttons()
  first.covers = await covers()
  await press('[data-cmd=mark_bold]')
  await press('[data-cmd=font_grow]')
  first.marks = await marks()
  first.pressed = await p.$eval('.minibar [data-cmd=mark_bold]', x => x.getAttribute('aria-pressed'))
  await p.click('.minibar [data-k=size]')
  await p.keyboard.type('20')
  await p.keyboard.press('Enter')
  await w(300)
  first.size = [await marks(), await selected(), await p.evaluate(() => A.view.hasFocus()), await shown()]
  // Esc סוגר קודם את רשימת הגופנים, ואחריה את הסרגל
  // במחשב עמוס רשימת הגופנים נפתחת באיחור, ו־Esc שקודם לה היה סוגר את הסרגל
  await p.click('.minibar [data-k=font]')
  await p.waitForSelector('.fp-box', { timeout: 15000 }).catch(() => {})
  const fonts = await p.evaluate(() => !!document.querySelector('.fp-box'))
  await p.keyboard.press('Escape')
  await w(100)
  first.fontList = [fonts, await p.evaluate(() => !!document.querySelector('.fp-box')), await shown()]
  await p.click('.minibar .has-menu')
  await w(250)
  first.styles = (await menuRows()).slice(0, 3)
  await p.evaluate(() =>
    [...document.querySelectorAll('.menu .mi')].find(x => /כותרת סעיף|רמה 3|כותרת 3/.test(x.textContent)).click()
  )
  await w(400)
  first.heading = await p.evaluate(() => A.view.state.doc.child(0).type.name + A.view.state.doc.child(0).attrs.level)
  await p.evaluate(() => R('style_body'))
  await away()
  first.escKeepsSelection = [await shown(), await selected()]

  // ----- מתי הוא לא מופיע ומתי הוא נעלם -----
  const hide = (out.hide = {})
  await p.keyboard.down('Shift')
  await p.keyboard.press('ArrowLeft')
  await p.keyboard.press('ArrowLeft')
  await p.keyboard.up('Shift')
  await w(400)
  hide.keyboard = await shown()
  // לחיצה במקום אחר קודם: לחיצה על טקסט מסומן מתחילה גרירה שלו
  const clear = async (i, n) => {
    const { x, y } = await at(i, n)
    await p.mouse.click(x, y)
  }
  const again = async () => {
    await clear(1, 70)
    await drag(await at(1, 6), await at(1, 22))
    return shown()
  }
  const until = async (name, act) => {
    const before = await again()
    await act()
    await w(200)
    hide[name] = [before, await shown()]
    await away()
  }
  await until('typing', () => p.keyboard.type('א'))
  await p.evaluate(() => R('undo'))
  await until('wheel', () => p.mouse.wheel({ deltaY: 60 }))
  await p.evaluate(() => (document.querySelector('.editor-pane').scrollTop = 0))
  await w(200)
  await until('scroll', () => p.evaluate(() => (document.querySelector('.editor-pane').scrollTop = 30)))
  await p.evaluate(() => (document.querySelector('.editor-pane').scrollTop = 0))
  await w(200)
  await again()
  const box = await p.$eval('.minibar', x => x.getBoundingClientRect().toJSON())
  await p.mouse.move(box.left - 120, box.top + 20, { steps: 3 })
  hide.fading = await p.$eval('.minibar', x => Number(x.style.opacity) > 0 && Number(x.style.opacity) < 1)
  await p.mouse.move(box.left + 5, box.top + 5, { steps: 3 })
  hide.back = await p.$eval('.minibar', x => x.style.opacity || '1')
  await p.mouse.move(60, 780, { steps: 5 })
  hide.far = await shown()
  await until('tab', () => p.evaluate(() => A.file.newDoc('plain')))
  await fresh()
  await until('dialog', () => press('[data-cmd=link]').then(() => w(400)))
  await p.keyboard.press('Escape')
  await w(300)
  await p.evaluate(() => R('format_painter'))
  await drag(await at(1, 6), await at(1, 22))
  hide.painter = await shown()
  await p.evaluate(() => (A.prefs.miniBar = false))
  hide.off = await again()
  await right(await at(1, 10))
  hide.offMenu = await shown()
  await p.keyboard.press('Escape')
  await p.evaluate(() => (A.prefs.miniBar = true))

  // ----- מעל תפריט הלחיצה הימנית -----
  const ctx = (out.menu = {})
  await again()
  await right(await at(1, 12))
  ctx.both = [await shown(), await p.evaluate(() => !!document.querySelector('.menu')), await covers()]
  ctx.offers = (await menuRows()).filter(x => /קישור|הערה חדשה/.test(x))
  await press('[data-cmd=mark_italic]')
  ctx.click = [
    await p.evaluate(() => !!document.querySelector('.menu')),
    await shown(),
    await marks(),
    await selected()
  ]
  await away()
  await right(await at(1, 40))
  await p.keyboard.press('Escape')
  await w(150)
  ctx.esc = [await shown(), await p.evaluate(() => !!document.querySelector('.menu'))]
  await right(await at(2, 12))
  ctx.link = (await menuRows()).filter(x => /קישור/.test(x))
  await p.evaluate(() =>
    [...document.querySelectorAll('.menu .mi')].find(x => x.textContent.includes('הסרת קישור')).click()
  )
  await w(400)
  ctx.unlinked = await p.evaluate(() => !document.querySelector('.ProseMirror a.ky-link'))

  // ----- טבלה ותמונה -----
  const more = (out.context = {})
  await drag(await at(3, 1), await at(3, 5))
  more.inCell = await buttons()
  await away()
  await clear(8, 1)
  await drag(await at(3, 1), await at(7, 1))
  more.cells = [await selected(), ...(await buttons())]
  // לחיצה ימנית על תא מסומן שאינו הראשון שומרת על בחירת התאים
  await away()
  await right(await at(4, 1))
  await press('[data-cmd=table_merge]')
  more.merged = await p.evaluate(() => document.querySelectorAll('.ProseMirror td').length)
  await p.evaluate(() => R('undo'))
  await away()
  const pic = await p.$eval('.ProseMirror figure.img-ed img', x => {
    const r = x.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  })
  await right(pic)
  more.picture = await buttons()
  await press('[data-cmd=image_rotate_right]')
  more.rotated = await p.evaluate(() => A.view.state.selection.node?.attrs.rot)
  await away()

  // ----- בתוך הערה -----
  await fresh()
  await p.evaluate(async () => {
    R('note:' + (A.meta.systems.find(s => s.role === 'foot') || A.meta.systems[0]).id)
    await new Promise(r => setTimeout(r, 500))
    const v = A.activeInner.innerView
    v.dispatch(v.state.tr.insertText('טקסט ההערה עם כמה מילים'))
    await new Promise(r => setTimeout(r, 700))
  })
  const inner = n =>
    p.evaluate(n => {
      const c = A.activeInner.innerView.coordsAtPos(n)
      return { x: c.left, y: (c.top + c.bottom) / 2 }
    }, n)
  await drag(await inner(5), await inner(11))
  out.note = [await buttons(), await press('[data-cmd=mark_bold]').then(marks)]
  await away()
  await p.evaluate(() => R('note_close'))

  // ----- בחירה בעכבר: שורה, פסקה, שורת טבלה ומשפט -----
  await fresh()
  const pick = (out.pick = {})
  const edge = await p.$eval('.ProseMirror', x => x.getBoundingClientRect().right + 6)
  const beside = async (i, n) => ({ x: edge, y: (await at(i, n)).y })
  const click = async (q, clickCount = 1) => {
    await p.mouse.click(q.x, q.y, { clickCount })
    await w(450)
    const text = await selected()
    pick.bar = await shown()
    await away()
    return text
  }
  const lineLength = (await click(await beside(0, 2))).length
  const whole = await p.evaluate(() => A.view.state.doc.child(0).textContent.length)
  pick.line = lineLength > 40 && lineLength < whole / 2
  await drag(await beside(0, 2), await beside(1, 2))
  pick.lines = (await selected()).split('|').length === 2
  await away()
  await p.mouse.click(edge, (await at(0, 2)).y, { count: 2 })
  await w(450)
  pick.paragraph = (await selected()).length === whole
  await away()
  pick.row = await click(await beside(3, 1))
  await p.keyboard.down('Control')
  pick.sentence = await click(await at(0, 30))
  await p.keyboard.up('Control')
  // לחיצה כפולה בטקסט בוחרת מילה (ולא נכשלת)
  await p.mouse.click((await at(0, 2)).x, (await at(0, 2)).y, { count: 2 })
  await w(450)
  pick.word = (await selected()).trim()
  await away()

  // ----- תאריך ושעה מהמקלדת -----
  await p.evaluate(() => {
    const v = A.view,
      T = v.state.selection.constructor
    v.dispatch(v.state.tr.setSelection(T.near(v.state.doc.resolve(1))))
    v.focus()
  })
  const before = await p.evaluate(() => A.view.state.doc.child(0).textContent.length)
  for (const key of ['KeyD', 'KeyT']) {
    await p.keyboard.down('Alt')
    await p.keyboard.down('Shift')
    await p.keyboard.press(key)
    await p.keyboard.up('Shift')
    await p.keyboard.up('Alt')
  }
  out.now = await p.evaluate(before => {
    const text = A.view.state.doc.child(0).textContent
    const added = text.slice(0, text.length - before)
    const day = new Intl.DateTimeFormat('he-IL', { dateStyle: 'long' }).format(new Date())
    return added.startsWith(day) && /^\d\d?:\d\d$/.test(added.slice(day.length))
  }, before)

  console.log(JSON.stringify({ ...out, errors }))
  await b.close()
})().catch(e => {
  console.log(JSON.stringify({ failed: String(e.stack).slice(0, 400) }))
  process.exit(1)
})
