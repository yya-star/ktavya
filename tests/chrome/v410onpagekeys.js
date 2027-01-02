// כתיבה על הדף: המקלדת והעכבר הולכים לפי השורות שבעמוד. חצים, Home ו־End, לחיצה כפולה ומשולשת, גרירה,
// לחיצה בשוליים ובתוך ביאור, והקלדה בסוף שורה. הכול במקשים אמיתיים, בפרופיל דפדפן נקי
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path'),
  opened = require('./opened.js')
const html = process.argv[2]
const wait = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: path.join(require('os').tmpdir(), 'ud410-' + Date.now())
  })
  const p = (await b.pages())[0]
  p.on('dialog', d => d.accept())
  const errors = []
  p.on('pageerror', e => errors.push(String(e).slice(0, 160)))
  await p.setViewport({ width: 1400, height: 1000 })
  await p.goto('file://' + html, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror', { timeout: 60000 })
  // כשמאגר הטיוטות עונה באיחור, הפתיחה נגמרת אחרי שהחיבור כבר נפתח, ומעבירה את הסמן לסופו
  await opened(p, 1500, 0)
  const text = fs.readFileSync(path.join(__dirname, '../../examples/writing.ktav'), 'utf8')
  await p.evaluate(async t => {
    const F = await import('ky/src/io/fileops.js')
    await F.openText(t, 'x.ktav')
  }, text)
  await wait(800)
  await p.evaluate(async () => {
    const { runCommand } = await import('ky/src/commands.js')
    runCommand('view_onpage')
  })
  // העימוד הראשון נמשך יותר במחשב עמוס: ממתינים לעמודים של החיבור שנפתח (עד אז נראים העמודים של הקודם),
  // לשורות עצמן, ולזה שהן נשארות במקומן
  await p.waitForFunction(
    async () => {
      const { services } = await import('ky/src/ctx/services.js'),
        { docState } = await import('ky/src/ctx/doc.js')
      if (services.pv?.onPage?.shown !== docState.view.state.doc) return false
      const lines = [...document.querySelectorAll('.pages-wrap .ln')].map(l => l.getBoundingClientRect()),
        seen = lines.map(r => Math.round(r.top)).join(),
        ready = lines.filter(r => r.width > 300 && r.height > 5).length > 5 && seen === window.linesSeen
      window.linesSeen = seen
      return ready
    },
    { polling: 700, timeout: 60000 }
  )

  // הסמן: באיזו שורה בעמוד הוא עומד, וכמה הוא רחוק מהקצוות של הטקסט שלה
  const now = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const s = app.view.state.selection,
        caret = document.querySelector('.op-caret'),
        q = caret.getBoundingClientRect(),
        mid = (q.top + q.bottom) / 2
      const lines = [...document.querySelectorAll('.pages-wrap .ln')],
        line = lines.findIndex(l => {
          const r = l.getBoundingClientRect()
          return r.top <= mid && r.bottom >= mid && r.left - 3 <= q.left && r.right + 3 >= q.left
        })
      let edge = null
      if (line >= 0) {
        const r = document.createRange()
        r.selectNodeContents(lines[line])
        const t = r.getBoundingClientRect()
        edge = { start: Math.abs(t.right - q.left) < 6, end: Math.abs(t.left - q.left) < 6 }
      }
      return {
        x: q.left,
        line,
        edge,
        from: s.from,
        to: s.to,
        head: s.head,
        size: s.$head.parent.content.size,
        text: app.view.state.doc.textBetween(s.from, s.to, '|'),
        marked: document.querySelectorAll('.op-sel').length,
        onpage: document.body.classList.contains('onpage')
      }
    })
  const press = async (key, shift) => {
    if (shift) await p.keyboard.down('Shift')
    await p.keyboard.press(key)
    if (shift) await p.keyboard.up('Shift')
    await wait(150)
    return now()
  }
  // שורה מלאה באמצע פסקה, שגם שתי השורות שאחריה מלאות
  const at = await p.evaluate(() => {
    const lines = [...document.querySelectorAll('.pages-wrap .ln')].map(l => l.getBoundingClientRect()),
      i = lines.findIndex(
        (r, n) => n > 1 && [0, 1, 2].every(k => lines[n + k]?.width > 300 && lines[n + k].height > 5)
      ),
      r = lines[i]
    return {
      line: i,
      x: r.left + r.width * 0.4,
      y: (r.top + r.bottom) / 2,
      right: r.right + 25,
      step: lines[i + 1].top - r.top
    }
  })
  const o = {}
  await p.mouse.click(at.x, at.y)
  await wait(300)
  const start = await now()
  // כשהלחיצה לא הגיעה לשורה, הדיווח אומר מה עמד שם ומה היה מצב העמודים
  o.click =
    start.line === at.line ||
    (await p.evaluate(
      async q => {
        const { services } = await import('ky/src/ctx/services.js'),
          { docState } = await import('ky/src/ctx/doc.js')
        const t = document.elementFromPoint(q.x, q.y),
          lines = [...document.querySelectorAll('.pages-wrap .ln')].map(l => Math.round(l.getBoundingClientRect().top))
        return {
          ...q,
          under: t && t.tagName + '.' + t.className + ' ' + t.textContent.slice(0, 60),
          focus: document.activeElement?.className,
          window: document.hasFocus(),
          shown: services.pv?.onPage?.shown === docState.view.state.doc,
          scroll: document.querySelector('.pages-wrap').parentElement.scrollTop,
          lines: lines.slice(0, 6).join()
        }
      },
      { ...at, start }
    ))
  const down = [await press('ArrowDown'), await press('ArrowDown')],
    up = [await press('ArrowUp'), await press('ArrowUp')]
  o.arrows = {
    lines: down.map(s => s.line - start.line),
    // הסמן נשאר באותו מקום לרוחב, וחוזר בדיוק לאן שהתחיל
    straight: down.every(s => Math.abs(s.x - start.x) < 12),
    back: up[1].from === start.from
  }
  const end = await press('End'),
    home = await press('Home')
  o.end = { sameLine: end.line === start.line, atEnd: end.edge?.end }
  o.home = { sameLine: home.line === start.line, atStart: home.edge?.start }
  const marked = await press('End', true)
  o.shiftEnd = { from: marked.from === home.from, to: marked.to === end.to, marked: marked.marked > 0 }

  await wait(500)
  await p.mouse.click(at.x, at.y, { count: 2 })
  await wait(200)
  const word = await now()
  o.word = {
    one: /^[^\s|]+$/.test(word.text),
    around: word.from <= start.from && word.to >= start.from,
    onpage: word.onpage
  }
  await wait(500)
  await p.mouse.click(at.x, at.y, { count: 3 })
  await wait(200)
  const all = await now()
  o.paragraph = all.to - all.from === all.size

  await wait(500)
  await p.mouse.move(at.x, at.y)
  await p.mouse.down()
  await p.mouse.move(at.x - 20, at.y + at.step, { steps: 4 })
  await p.mouse.move(at.x, at.y + at.step * 2, { steps: 4 })
  await p.mouse.up()
  await wait(200)
  const dragged = await now()
  o.drag = { anchor: dragged.from === start.from, head: dragged.to === down[1].from, marked: dragged.marked >= 3 }

  await wait(500)
  await p.mouse.click(at.right, at.y)
  await wait(200)
  const margin = await now()
  o.margin = { line: margin.line === start.line, start: margin.from === home.from }

  // הקלדה בסוף השורה שאחריה ממשיכה הפסקה
  await press('End')
  await p.keyboard.type('קק')
  await wait(50)
  o.typed = await p.evaluate(() => document.querySelector('.pages-wrap').textContent.includes('קק'))
  await wait(1500)
  const after = await now()
  o.typedAt = { doc: after.from === end.to + 2, shown: after.line >= 0 }

  // דפדוף: מתקדם בטקסט, והסמן נשאר בחלון
  const paged = await press('PageDown')
  o.pageDown = paged.from > after.from && paged.line >= 0
  o.pageUp = (await press('PageUp')).from < paged.from

  // לחיצה בתוך הטקסט של ביאור: הביאור נפתח, והסמן במקום שלחצו
  const note = await p.evaluate(() => {
    for (const e of document.querySelectorAll('.pages-wrap .flow-piece')) {
      const n = e.querySelector('[data-nid]:not(.nmark)')
      if (!n || n.textContent.length < 25 || n.dataset.nid !== e.dataset.flowId) continue
      e.scrollIntoView({ block: 'center' })
      const r = e.querySelector('.ln').getBoundingClientRect()
      return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }
    }
    return null
  })
  if (note) {
    await wait(300)
    await p.mouse.click(note.x, note.y)
    await wait(600)
    o.note = await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const inner = app.activeInner?.innerView
      return inner && { focus: inner.hasFocus(), inside: inner.state.selection.from > 2 }
    })
  } else o.note = null
  o.errors = errors
  console.log(JSON.stringify(o, null, 1))
  await b.close()
})()
