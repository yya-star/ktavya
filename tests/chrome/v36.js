// (1) פתיחה כשחלונית הצד על סגנונות/ביאורים לא נתקעת (באג אמיתי מ־Windows); (2) מאגר טיוטות שלא מגיב – פותחים חיבור חדש ולא נתקעים;
// (3) כתיבה על הדף: לחיצה בעמוד, הקלדה מופיעה מיד, ביאור נפתח בלחיצה על ציון; (4) חלונית הסגנונות החדשה; (5) רצועה בלי גלילה, סרגל הביאורים בשורת הלשוניות
const puppeteer = require('puppeteer-core')
const opened = require('./opened.js')
const fs = require('fs')
const path = require('path')
const html = process.argv[2]
const w = ms => new Promise(r => setTimeout(r, ms))
const launch = ud =>
  puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: ud
  })
;(async () => {
  const r = {},
    errs = []
  let b = await launch('/tmp/ud36a-' + Date.now())
  let p = (await b.pages())[0]
  p.on('dialog', d => d.accept())
  p.on('pageerror', e => errs.push(String(e).slice(0, 100)))
  await p.setViewport({ width: 1400, height: 900 })
  await p.goto('file://' + html)
  await opened(p, 2000)
  r.startup = {}
  for (const tab of ['styles', 'notes', 'orphans', 'struct']) {
    await p.evaluate(async t => {
      const { app } = await import('ky/src/ctx.js')
      app.prefs.outline = true
      app.prefs.outlineTab = t
      app.savePrefs()
    }, tab)
    await p.goto('file://' + html)
    await opened(p, 2200)
    r.startup[tab] = await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      return !!app.ready && app.tabs.length > 0
    })
  }
  // חלונית הסגנונות
  r.styles = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.ui.stylesPane()
    await new Promise(r => setTimeout(r, 300))
    const rows = [...document.querySelectorAll('.sp-row')]
    const cur = document.querySelector('.sp-row.cur .sp-name')?.textContent
    rows[1].click()
    await new Promise(r => setTimeout(r, 200))
    const $f = app.view.state.selection.$from
    return {
      rows: rows.length,
      cur,
      applied: $f.parent.attrs.style || $f.parent.type.name,
      find: !!document.querySelector('details.sp-find'),
      old: document.querySelectorAll('.style-card').length
    }
  })
  // רצועה וסרגל הביאורים
  r.ribbon = {}
  for (const W of [1456, 1280]) {
    await p.setViewport({ width: W, height: 900 })
    await w(400)
    r.ribbon[W] = await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      // בדיקת התאימות שומרת על תמונת הסרגל הישן. ברירת המחדל החדשה נבדקת ב־ux-navigation.
      app.prefs.uxNavigation = false
      app.emit('ribbon')
      const over = []
      for (const t of [...document.querySelectorAll('.ribbon-tabs [data-tab]')].map(x => x.dataset.tab)) {
        app.prefs.ribbonTab = t
        app.prefs.ribbonCollapsed = false
        app.emit('ribbon')
        await new Promise(r => setTimeout(r, 80))
        const rb = document.querySelector('.ribbon')
        if (rb.scrollWidth > rb.clientWidth + 2 && t !== 'layout') over.push(t)
      }
      return {
        tabs: [...document.querySelectorAll('.ribbon-tabs [data-tab]')].map(x => x.dataset.tab).join(','),
        over,
        stripInTabs: !!document.querySelector('.ribbon-tabs .note-strip'),
        stripBtns: document.querySelectorAll('.ribbon-tabs .note-strip .series-buttons button').length,
        dupBtns: document.querySelectorAll('.note-strip [data-action=styles_pane],.note-strip [data-action=print]')
          .length
      }
    })
  }
  // כתיבה על הדף
  await p.setViewport({ width: 1500, height: 950 })
  const ex = fs.readFileSync(path.join(__dirname, '../../examples/writing.ktav'), 'utf8')
  await p.evaluate(async t => {
    const F = await import('ky/src/io/fileops.js')
    await F.openText(t, 'x.ktav')
  }, ex)
  await w(800)
  await p.evaluate(async () => {
    const { runCommand } = await import('ky/src/commands.js')
    runCommand('view_onpage')
  })
  await w(2500)
  await opened.until(p, () => document.querySelectorAll('.pages-wrap .flow-piece[data-flow-id] [data-bid]').length > 1)
  await opened.until(p, () => document.querySelector('.pages-wrap .flow-piece [data-nid]'))
  const pt = await p.evaluate(() => {
    const pc = [...document.querySelectorAll('.pages-wrap .flow-piece[data-flow-id]')].filter(x =>
      x.querySelector('[data-bid]')
    )[1]
    const q = pc.getBoundingClientRect()
    return { x: q.x + q.width / 2, y: q.y + q.height / 2 }
  })
  await p.mouse.click(pt.x, pt.y)
  await w(200)
  await opened.until(p, () => document.querySelector('.op-caret')?.style.display === 'block')
  const c1 = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    return {
      onpage: document.body.classList.contains('onpage'),
      focus: app.view.hasFocus(),
      caret: document.querySelector('.op-caret').style.display
    }
  })
  await p.keyboard.type('שלוםקק', { delay: 30 })
  await w(50)
  c1.instant = await p.evaluate(() => document.querySelector('.pages-wrap').textContent.includes('שלוםקק'))
  await w(1300)
  await opened.until(p, () => window.__ky.view.state.doc.textContent.includes('שלוםקק'))
  c1.doc = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const s = app.view.state.selection.from
    return app.view.state.doc.textBetween(s - 6, s)
  })
  c1.after = await p.evaluate(
    () =>
      document.querySelector('.pages-wrap').textContent.includes('שלוםקק') &&
      document.querySelector('.op-caret').style.display
  )
  // החלונית הצפה, כפי שנבחרה בהגדרות; הכתיבה על הדף עצמו ב־v422
  const nm = await p.evaluate(async () => {
    const { userPrefs } = await import('ky/src/ctx/prefs.js')
    userPrefs.prefs.notesOnPage = false
    const n = document.querySelector('.pages-wrap .flow-piece [data-nid]')
    const q = n.getBoundingClientRect()
    return { x: q.x + q.width / 2, y: q.y + q.height / 2 }
  })
  await p.mouse.click(nm.x, nm.y)
  await w(500)
  await opened.until(p, () => document.querySelector('.note-panel.open'))
  c1.note = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const pn = document.querySelector('.note-panel.open')
    const q = pn && pn.getBoundingClientRect()
    return { open: !!app.activeInner, visible: !!q && q.left >= 0 && q.top >= 0 && q.width > 100 }
  })
  await p.keyboard.press('Escape')
  await w(200)
  await p.evaluate(async () => {
    const { runCommand } = await import('ky/src/commands.js')
    runCommand('view_write')
  })
  await w(300)
  c1.backToWrite = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    return !document.body.classList.contains('onpage') && app.prefs.view === 'write' && !app.prefs.onPage
  })
  r.onpage = c1
  await b.close()
  // מאגר טיוטות שלא מגיב
  const ud = '/tmp/ud36b-' + Date.now()
  b = await launch(ud)
  p = (await b.pages())[0]
  p.on('dialog', d => d.accept())
  await p.setViewport({ width: 1400, height: 900 })
  await p.goto('file://' + html)
  await opened(p, 2000)
  await p.keyboard.type('טקסט', { delay: 20 })
  await w(1200)
  // בלי טיוטה שמורה היומן נכתב שוב בסגירה, ואז החיבור חוזר ממנו ולא מחכה למאגר
  await opened.until(p, () => window.__ky.tab.lastDraftSave && !window.__ky.tab.draftDirty)
  await p.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (/journal/i.test(k)) localStorage.removeItem(k)
  })
  await b.close()
  b = await launch(ud)
  p = (await b.pages())[0]
  p.on('dialog', d => d.accept())
  await p.setViewport({ width: 1400, height: 900 })
  await p.evaluateOnNewDocument(() => {
    indexedDB.open = function () {
      return {}
    }
  })
  await p.goto('file://' + html)
  // הפתיחה ממתינה למאגר שש שניות, ומחשב עמוס מאחר עוד: ממתינים להודעה ולא לזמן קבוע
  await p
    .waitForFunction(() => [...document.querySelectorAll('.toast')].some(t => /מאגר הטיוטות/.test(t.textContent)), {
      timeout: 30000
    })
    .catch(() => {})
  await w(300)
  r.dbHang = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    return {
      ready: !!app.ready,
      tabs: app.tabs.length,
      warn: [...document.querySelectorAll('.toast')].some(t => /מאגר הטיוטות/.test(t.textContent)),
      pending: (app.prefs.openTabs || []).length >= 2
    }
  })
  await b.close()
  r.errors = errs.length
  console.log(JSON.stringify(r, null, 1))
})()
