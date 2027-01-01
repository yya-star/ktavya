// סרגל צף (ui/minibar), בחירת שורה בשוליים, בחירת משפט ולחיצה ימנית – עם עכבר ומקלדת אמיתיים
const puppeteer = require('puppeteer-core')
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
  await w(2500)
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


  const other = process.env.FLIP ? await b.newPage() : null
  if (other) await p.bringToFront()
  await p.evaluate(() => {
    window.LOG = []
    const t0 = performance.now(), L = (...a) => LOG.push(Math.round(performance.now() - t0) + ' ' + a.join(' '))
    window.L = L
    for (const e of ['focusin', 'focusout', 'mousedown', 'keydown'])
      addEventListener(e, x => L(e, x.target?.className || x.target?.tagName || 'win', x.key || ''), true)
    addEventListener('blur', e => e.target === window && L('WINBLUR')); addEventListener('focus', e => e.target === window && L('WINFOCUS'))
    const v = A.view, u = v.updateState.bind(v)
    v.updateState = s => { const { from, to } = v.state.selection; u(s); const n = v.state.selection; if (n.from !== from || n.to !== to) L('SEL', from, to, '->', n.from, n.to, new Error().stack.split('\n').slice(2, 7).map(x => x.trim().split(' ')[1]).join('<')) }
  })
  const N = +process.env.N || 10
  let bad = 0
  const rnd = m => w(Math.random() * m)
  const flip = async () => { if (other && Math.random() < 0.5) { await other.bringToFront(); await rnd(60); await p.bringToFront() } }
  for (let n = 0; n < N; n++) {
    await fresh(); await p.evaluate(() => { LOG.length = 0 })
    await p.mouse.click((await at(1, 70)).x, (await at(1, 70)).y)
    await drag(await at(0, 6), await at(0, 22))
    const r = { n }
    try {
      await press('[data-cmd=mark_bold]')
      await p.click('.minibar [data-k=size]'); await rnd(50)
      await p.keyboard.type('20'); await p.keyboard.press('Enter'); await rnd(300); await flip()
      r.s1 = await selected()
      await p.click('.minibar [data-k=font]'); await p.waitForSelector('.fp-box', { timeout: 3000 }); await flip()
      await p.keyboard.press('Escape'); await rnd(100); await flip()
      r.s2 = await selected()
      await p.click('.minibar .has-menu'); await rnd(250); await flip()
      r.s3 = await selected()
      await p.evaluate(() => [...document.querySelectorAll('.menu .mi')].find(x => /כותרת 3/.test(x.textContent)).click())
      await rnd(400)
      r.h = await p.evaluate(() => A.view.state.doc.child(0).type.name)
      await p.evaluate(() => R('style_body')); await away()
      r.s4 = await selected()
    } catch (e) { r.err = e.message }
    if (r.h !== 'heading' || !r.s4 || r.err) { bad++; if (bad < 4) console.log(JSON.stringify(r), '\n' + (await p.evaluate(() => LOG.join('\n')))) }
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape')
  }
  console.log('bad', bad, 'of', N)
  await b.close()
})().catch(e => {
  console.log(JSON.stringify({ failed: String(e.stack).slice(0, 400) }))
  process.exit(1)
})
