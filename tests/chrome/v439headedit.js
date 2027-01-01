// כתיבה בכותרת העליונה והתחתונה במקומן בדפי הכתיבה (ui/pages/headedit.js): לחיצה כפולה, שדות, יציאה, וביטול אחד. עכבר
// ומקלדת אמיתיים
const puppeteer = require('puppeteer-core')
const path = require('path')
const opened = require('./opened.js')
const html = path.resolve(process.argv[2])
const wait = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox']
  })
  const p = await b.newPage(),
    out = {},
    errors = []
  p.on('pageerror', e => errors.push(e.message))
  await p.setViewport({ width: 1400, height: 1000 })
  await p.evaluateOnNewDocument(() => {
    if (!localStorage.getItem('ktav-studio-prefs'))
      localStorage.setItem('ktav-studio-prefs', JSON.stringify({ startScreen: false }))
  })
  await p.goto('file://' + html)
  await opened(p)
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const F = await import('ky/src/io/fileops.js')
    const M = await import('ky/src/doc/model.js')
    const PL = await import('ky/src/ui/pages/printlayout.js')
    const { schema: S } = await import('ky/src/doc/schema.js')
    const { newId } = await import('ky/src/util.js')
    const text = 'ענן קשת נחל סלע חול גשם '.repeat(60),
      P = () => S.nodes.paragraph.create({ id: newId() }, S.text(text)),
      H = t => S.nodes.heading.create({ id: newId(), level: 1 }, S.text(t)),
      meta = PL.applyNewDocLayout(M.newDocMeta('ספר הבדיקה'))
    Object.assign(meta.layout.page, { header: true, headerText: 'auto' })
    F.addTab(
      F.makeTab(
        S.nodes.doc.create(null, [
          H('פרק א'),
          ...Array.from({ length: 9 }, P),
          S.nodes.section_break.create({ id: newId() }),
          H('פרק ב'),
          P()
        ]),
        meta
      )
    )
    const pw = () => app.pageWrite
    const flat = e => (e ? [...e.children].map(x => x.innerText.replace(/\s*\n\s*/g, '⏎')).join('/') : '')
    window.T = {
      app,
      count: () => pw().pages.length,
      head: k => flat((k ? pw().pageEls.get(pw().pages[k - 1].uid).top : pw().firstHeader).querySelector('.pw-head')),
      foot: k => {
        const { num } = pw().pageEls.get(pw().pages[k].uid)
        return num.children.length ? flat(num) : num.textContent
      },
      /** נקודה על המסך באזור הכותרת של עמוד. x – חלק מרוחב הדף, מימין */
      spot: (k, part, x) => {
        const g = pw().geom(),
          ratio = pw().ratio(),
          paper = pw().paper.getBoundingClientRect(),
          at = () => pw().pageTop(k) + (part === 'top' ? g.top * 0.5 : g.H - g.bottom * 0.5) * ratio,
          pane = pw().ws.editorPane
        pane.scrollTop += at() - 500
        return [paper.right - paper.width * x, at()]
      },
      state: () => ({
        open: !!document.querySelector('.pw-hfedit'),
        body: document.activeElement === app.view.dom,
        zones: JSON.stringify(app.meta.layout.page.hfZones || null)
      }),
      edit: () => {
        const box = document.querySelector('.pw-hfedit')
        return [
          [...box.querySelectorAll('.hfe-text')].map(t => t.textContent).join('/'),
          document.activeElement.getAttribute('aria-label'),
          box.querySelector('.hint').textContent,
          [...box.querySelectorAll('.hfe-field')].map(f => f.dataset.token).join()
        ]
      },
      /** המרחק בפיקסלים בין התיבה לשורה שמצוירת בדף */
      off: k => {
        const a = document.querySelector('.pw-hfedit .pw-zones').getBoundingClientRect(),
          b = (k ? pw().pageEls.get(pw().pages[k - 1].uid).top : pw().firstHeader)
            .querySelector('.pw-head')
            .getBoundingClientRect()
        return [a.top - b.top, a.right - b.right, a.left - b.left, a.height - b.height].map(v => Math.round(v))
      }
    }
  })
  await wait(1500)
  const T = (f, ...a) => p.evaluate((f, a) => window.T[f](...a), f, a)
  const double = async (k, part, x = 0.5) => {
    await T('spot', k, part, x)
    await wait(300)
    const [px, py] = await T('spot', k, part, x)
    await p.mouse.click(px, py, { clickCount: 2 })
    await wait(300)
  }
  const combo = async (key, ...mods) => {
    for (const m of mods) await p.keyboard.down(m)
    await p.keyboard.press(key)
    for (const m of mods.reverse()) await p.keyboard.up(m)
    await wait(200)
  }
  const undo = async () => {
    await combo('KeyZ', 'Control')
    await wait(600)
  }

  // ---------- כותרת רגילה: נפתחת, ובלי שינוי לא נכתב כלום ----------
  out.before = [await T('head', 1), await T('foot', 1)]
  await double(1, 'top')
  out.open = await T('edit')
  out.place = await T('off', 1)
  await p.keyboard.press('Escape')
  await wait(300)
  out.untouched = await T('state')

  // ---------- כתיבה ליד שדה, ויציאה בלחיצה בגוף ----------
  await double(1, 'top')
  await p.keyboard.type(' ועוד')
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT })
  out.typing = [await T('edit').then(e => e[0]), await T('head', 1)]
  const [x, y] = await T('spot', 1, 'top', 0.5)
  await p.mouse.click(x, y + 250)
  await wait(900)
  out.saved = [await T('head', 1), await T('head', 2), (await T('state')).open]
  await undo()
  out.undone = [await T('head', 1), (await T('state')).zones]
  await combo('KeyY', 'Control')
  await wait(600)
  out.redone = await T('head', 1)

  // ---------- הכותרת התחתונה: שלוש שורות לכל היותר, ומחיקה של שדה כיחידה אחת ----------
  await double(0, 'bottom')
  out.foot = await T('edit')
  await p.keyboard.press('Backspace')
  out.fieldGone = (await T('edit'))[0]
  await combo('KeyZ', 'Control') // ביטול בתוך העריכה
  out.fieldBack = (await T('edit'))[3]
  for (const t of ['א', 'ב', 'ג']) {
    await p.keyboard.press('Enter')
    await p.keyboard.type(t)
  }
  await p.keyboard.press('Tab')
  await p.keyboard.type('שמאל')
  await p.select('.hfe-bar select', '{שם}')
  await wait(100)
  await p.keyboard.type('!')
  out.inserted = await T('edit')
  await p.keyboard.press('Escape')
  await wait(900)
  out.lines = [await T('foot', 0), await T('foot', 1), (await T('state')).body]
  await undo()
  out.oneStep = await T('foot', 0)

  // מקש של התוכנה (חיפוש): הכותרת נשמרת קודם
  await double(1, 'top')
  await p.keyboard.type('!')
  await combo('KeyF', 'Control')
  await wait(800)
  out.shortcut = [await T('head', 1), (await T('state')).open]
  await p.keyboard.press('Escape')

  // ---------- זוגי ואי־זוגי, ועמוד ראשון ----------
  await p.evaluate(() => {
    Object.assign(window.T.app.meta.layout.page, { hdrDiffOddEven: true, hdrFirst: true })
    window.T.app.metaChanged()
  })
  await wait(900)
  for (const [k, t] of [
    [0, 'פותח'],
    [1, 'זוגי'],
    [2, 'אי']
  ]) {
    await double(k, 'top', 0.1)
    out['kind' + k] = (await T('edit')).slice(1, 3)
    await p.keyboard.type(t)
    await p.keyboard.press('Escape')
    await wait(800)
  }
  const last = (await T('count')) - 1
  out.kinds = [await T('head', 0), await T('head', 1), await T('head', 2)]

  // ---------- למקטע יש כותרות משלו: נכתב אליו, והחיבור לא משתנה ----------
  await p.evaluate(async () => {
    const { app } = window.T,
      { doc, tr } = app.view.state
    const pos = [...doc.children].reduce(
      (at, n) => (at.found || n.type.name === 'section_break' ? { ...at, found: true } : { pos: at.pos + n.nodeSize }),
      { pos: 0 }
    ).pos
    const hf = { hfZones: { top: { odd: ['', 'נספח', ''] }, bottom: { odd: ['', '{עמוד}', ''] } } }
    app.view.dispatch(tr.setNodeMarkup(pos, null, { ...doc.nodeAt(pos).attrs, hf }))
  })
  await wait(900)
  const zones = (await T('state')).zones
  await double(last, 'top')
  out.sectionEdit = await T('edit')
  await p.keyboard.type(' ב')
  await p.keyboard.press('Escape')
  await wait(900)
  out.section = [await T('head', last), (await T('state')).zones === zones, await T('head', 1)]

  // ---------- הדבקה ארוכה: נכנסות השורות שיש להן מקום ----------
  await p.evaluate(() => {
    const source = document.body.appendChild(document.createElement('textarea'))
    source.value = 'שלג\nברד\nטל\nמטר\nרוח'
    source.select()
    document.execCommand('copy')
    source.remove()
  })
  await double(1, 'top')
  await p.keyboard.press('Tab')
  await combo('KeyV', 'Control')
  await p.keyboard.press('Escape')
  await wait(800)
  out.pasted = await T('head', 1)
  await undo()

  // ---------- התיבה פתוחה והחיבור נשמר, נסגר או מתחלף בלי לחיצה: מה שנכתב לא הולך לאיבוד ----------
  const clear = () =>
      p.evaluate(() => {
        const { tab } = window.T.app
        tab.dirty = tab.draftDirty = false
      }),
    dirty = () => p.evaluate(() => window.T.app.tab.dirty)
  await clear()
  await double(1, 'top')
  out.cleanOpen = await dirty()
  await p.keyboard.type(' טיוטה')
  out.dirtyOpen = await dirty()
  await p.evaluate(async () => (await import('ky/src/io/fileops.js')).saveDraft())
  await wait(900)
  out.draft = [await T('head', 1), (await T('state')).open]
  await p.keyboard.type(' סגירה')
  await clear()
  out.leaving = await p.evaluate(() => {
    const e = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(e)
    return e.defaultPrevented
  })
  await wait(900)
  out.left = [await T('head', 1), (await T('state')).open]
  await p.keyboard.type(' מעבר')
  out.switched = await p.evaluate(async () => {
    const F = await import('ky/src/io/fileops.js')
    const M = await import('ky/src/doc/model.js')
    const { app } = window.T,
      old = app.tab
    F.addTab(F.makeTab(F.emptyDoc('אחר'), M.newDocMeta('אחר')))
    const now = {
      old: old.meta.layout.page.hfZones.top.even,
      other: JSON.stringify(app.tab.meta.layout.page).includes('מעבר'),
      open: !!document.querySelector('.pw-hfedit'),
      dirty: [old.dirty, app.tab.dirty]
    }
    F.switchTab(old)
    return now
  })
  await wait(1200)
  out.back = await T('head', 1)

  // ---------- "אפשרויות" פותח את החלון באותו אזור ----------
  await double(1, 'top', 0.1)
  await p.evaluate(() =>
    [...document.querySelectorAll('.hfe-bar button')].find(b => b.textContent === 'אפשרויות…').click()
  )
  await wait(500)
  out.dialog = await p.evaluate(() => [
    document.querySelector('.dlg')?.getAttribute('aria-label'),
    document.activeElement.getAttribute('aria-label')
  ])
  out.errors = errors
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})()
