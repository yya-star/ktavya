// עלון: הידיות יושבות על המסגרת גם כשיש פס גלילה, והזזה בעכבר עובדת מהלחיצה הראשונה, מהקו, מהשוליים ומהידית,
// וגם בזמן כתיבה בתוך המסגרת – בלי לצאת ממנה ובלי לאבד את הסמן
// usage: node v410leafletmove.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  opened = require('./opened.js'),
  path = require('path')
const html = path.resolve(process.argv[2] || path.join(__dirname, '../../source/KtavYad.html'))
const wait = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    // פס גלילה אמיתי: בלעדיו ההזזה של הידיות לא נראית
    ignoreDefaultArgs: ['--hide-scrollbars'],
    headless: true
  })
  const p = await b.newPage(),
    errs = []
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  await p.setViewport({ width: 1400, height: 900 })
  await p.goto('file://' + html)
  await opened(p, 2000)
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { newLeaflet } = await import('ky/src/leaflet/model.js')
    const { schema: S } = await import('ky/src/doc/schema.js')
    const { newId } = await import('ky/src/util.js')
    window.app = app
    const { meta } = newLeaflet('blank', 'עלון')
    const text = { type: 'text', page: 0, w: 60, h: 40, rot: 0, z: 1, seq: 0, cols: 1, gap: 4, pad: 2, valign: 'top' }
    meta.leaflet.frames = [
      { ...text, id: 'a', story: 'a', x: 20, y: 20 },
      { ...text, id: 'b', story: 'b', x: 120, y: 30 },
      { id: 'i', type: 'image', page: 0, x: 20, y: 120, w: 50, h: 40, rot: 0, z: 1 },
      { ...text, id: 'k', story: 'a', seq: 1, x: 120, y: 120, lock: true }
    ]
    const kids = ['a', 'b'].flatMap(id => [
      S.nodes.page_break.create({ id: newId(), story: id, name: id }),
      S.nodes.paragraph.create({ id: newId() }, S.text('שורה לדוגמה'))
    ])
    app.file.addTab(app.file.makeTab(S.nodes.doc.createChecked(null, kids), meta))
    await new Promise(r => setTimeout(r, 800))
  })
  const ev = (f, a) => p.evaluate(f, a)
  const box = s =>
    ev(s => {
      const r = document.querySelector(s).getBoundingClientRect()
      return { x: r.x, y: r.y, w: r.width, h: r.height }
    }, s)
  const at = id => ev(id => (f => [f.x, f.y])(app.leaflet.frame(id)), id)
  const sel = id => `.ly-frame[data-id="${id}"]`
  // דף עמוס מצייר את התוצאה מאוחר יותר: בודקים שוב עד שהיא מגיעה, עד שש שניות
  const soon = async check => {
    for (let i = 0; i < 40; i++) {
      if (await check()) return true
      await wait(150)
    }
    return false
  }
  // גרירה שמאלה ולמטה; מחזיר אם המסגרת זזה כך
  const drag = async (id, x, y, stays = false) => {
    const was = await at(id)
    await p.mouse.move(x, y)
    await p.mouse.down()
    for (let i = 1; i <= 8; i++) {
      await p.mouse.move(x - i * 3, y + i * 5)
      await wait(25)
    }
    await p.mouse.up()
    await wait(350)
    const moved = async () => {
      const now = await at(id)
      return now[0] < was[0] - 2 && now[1] > was[1] + 5
    }
    return stays ? moved() : soon(moved)
  }
  const from = async (id, dx, dy) => {
    const r = await box(sel(id))
    return drag(id, r.x + dx, r.y + dy)
  }
  const grip = async id => {
    const r = await box('.ly-grip')
    return drag(id, r.x + r.w / 2, r.y + r.h / 2)
  }
  // המרחק הגדול ביותר בין הידיות לפינות המסגרת
  const off = async id => {
    await ev(id => app.leaflet.select(id), id)
    await wait(150)
    const fits = () =>
      ev(id => {
        const t = app.leaflet.frameEl(id).getBoundingClientRect()
        const c = [...document.querySelectorAll('.moveable-direction.moveable-control')].map(x =>
          x.getBoundingClientRect()
        )
        const xs = c.map(r => r.x + r.width / 2),
          ys = c.map(r => r.y + r.height / 2)
        const d = [
          Math.min(...xs) - t.left,
          Math.max(...xs) - t.right,
          Math.min(...ys) - t.top,
          Math.max(...ys) - t.bottom
        ]
        return Math.max(...d.map(Math.abs)) < 1
      }, id)
    return soon(fits)
  }
  const o = { handles: [] }
  o.scrollbar = await ev(() => app.leaflet.scroller.clientLeft > 0)
  for (const z of [0.6, 1, 2]) {
    await ev(z => app.leaflet.setZoom(z), z)
    o.handles.push([z, await off('a'), await off('i')])
    await ev(() => app.leaflet.scroller.scrollBy(-90, 60))
    o.handles.push([z, await off('b')])
  }
  await ev(() => {
    app.leaflet.setZoom(1)
    app.leaflet.scroller.scrollTo(0, 0)
    app.leaflet.select(null)
  })

  o.firstPress = await from('a', 40, 70)
  o.otherWhileSelected = [await from('b', 40, 70), JSON.stringify(await at('a'))]
  o.image = await from('i', 40, 70)
  // מחשב עמוס: הידיות נקשרות למסגרת מאוחר יותר, והגרירה הראשונה עדיין מזיזה אותה
  const cdp = await p.createCDPSession()
  o.busy = []
  for (const id of ['a', 'b', 'i']) {
    await ev(() => app.leaflet.select(null))
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    o.busy.push(await from(id, 40, 70))
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  }
  await ev(() => app.leaflet.select('b'))
  await wait(150)
  o.line = await from('b', 50, 0)
  o.nearLine = await from('b', 50, -5)
  o.grip = await grip('b')

  const r = await box(sel('b'))
  await p.mouse.click(r.x + 150, r.y + 15, { clickCount: 2 })
  await wait(400)
  const writing = () => ev(() => [app.leaflet.editing?.id, app.view.hasFocus(), !!app.leaflet.moveable.target])
  o.writing = await writing()
  o.writingGrip = [await grip('b'), await writing()]
  await p.keyboard.type('א')
  o.writingLine = [await from('b', 50, -3), await writing()]
  // מחשב עמוס: הציור שאחרי ההקלדה מגיע בין הלחיצה לתחילת הגרירה
  await ev(() => {
    const raf = window.requestAnimationFrame
    window.requestAnimationFrame = f => raf(() => setTimeout(() => f(performance.now()), 60))
    addEventListener('mousedown', () => app.leaflet.schedule(20), { once: true, capture: true })
    addEventListener('mouseup', () => (window.requestAnimationFrame = raf), { once: true, capture: true })
  })
  o.redrawAfterPress = [await from('b', 50, -3), await writing()]
  await p.keyboard.type('ב')
  const g = await box('.ly-grip')
  await p.mouse.click(g.x + 5, g.y + 5)
  await wait(200)
  await p.keyboard.type('ג')
  o.afterClick = await writing()
  o.typedTogether = await ev(() => app.view.state.doc.textContent.includes('אבג'))
  const inside = await box(sel('b'))
  o.insideDoesNotMove = !(await drag('b', inside.x + 80, inside.y + 60, true))

  o.locked = await ev(() => {
    app.leaflet.exitEdit()
    app.leaflet.select('k')
    return document.querySelectorAll('.ly-ring,.ly-grip').length
  })
  o.errors = errs
  console.log(JSON.stringify(o, null, 1))
  await b.close()
})()
