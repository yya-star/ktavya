// פתיחה על ריק – הסמן במסמך, הקלדה של כמה אותיות נשמרת (רציף ודפים); פקודות כותרת בלי שגיאה
const puppeteer = require('puppeteer-core')
const opened = require('./opened.js')
;(async () => {
  const html = process.argv[2]
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud211-' + Date.now()
  })
  const p = await b.newPage()
  p.on('dialog', d => d.accept()) /* יציאה עם שינויים שואלת (beforeunload) – מאשרים כמו משתמש */
  await p.setViewport({ width: 1400, height: 1000 })
  const errs = []
  p.on('pageerror', e => errs.push(String(e)))
  const w = ms => new Promise(r => setTimeout(r, ms))
  const st = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const ae = document.activeElement
      return {
        focusInEditor: !!(ae && ae.closest && ae.closest('.ProseMirror')),
        text: app.view.state.doc.textContent,
        blocks: (() => {
          const a = []
          app.view.state.doc.forEach(n => a.push(n.type.name + (n.attrs.level || '') + ':' + n.textContent))
          return a.join(' | ')
        })(),
        errToast: [...document.querySelectorAll('.toast')]
          .map(t => t.textContent)
          .filter(t => /שגיאה/.test(t))
          .join('|'),
        errors: app.errors.length
      }
    })
  const r = {}
  for (const mode of ['flow', 'pages']) {
    if (mode === 'pages') {
      await p.evaluate(async () => {
        const { app } = await import('ky/src/ctx.js')
        app.prefs.writeLayout = 'pages'
        app.prefs.startNew = true
        app.savePrefs()
      })
    }
    await p.goto('file://' + html)
    await opened(p, 2500)
    const o = { start: await st() }
    await p.keyboard.type('שלום עולם', { delay: 30 })
    await w(300)
    o.typed = await st()
    // כותרות
    o.heads = await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const { runCommand } = await import('ky/src/commands.js')
      const out = []
      for (const c of ['h1', 'h2', 'h3', 'h4', 'h1']) {
        const ok = runCommand(c)
        await new Promise(r => setTimeout(r, 50))
        out.push([
          c,
          ok,
          app.view.state.selection.$from.parent.type.name + (app.view.state.selection.$from.parent.attrs.level || '')
        ])
      }
      return out
    })
    // לחיצה על כפתורי הכותרת ברצועה (כמו המשתמש), גם כשהערה פתוחה לעריכה
    o.clicks = []
    for (const c of ['h2', 'h1', 'h3']) {
      const ok = await p.evaluate(c => {
        // מראה אופיס: כרטיס בגלריית הסגנונות; קלאסי: בורר הסגנון
        let card = document.querySelector('.ribbon .sg-card[data-style="' + c + '"]')
        // סגנון שלא בשלושת הכרטיסים הגלויים – מחלון כל הסגנונות
        if (!card && document.querySelector('.ribbon .sg')) {
          document.querySelector('.ribbon .sg-side .sg-nav:last-child').click()
          card = document.querySelector('.sg-pop .sg-card[data-style="' + c + '"]')
        }
        if (card) {
          card.click()
          return 'ok'
        }
        const sel = [...document.querySelectorAll('.ribbon select[data-k=styles]')].find(x => x.offsetParent)
        if (!sel) return 'nosel'
        if (![...sel.options].some(o => o.value === c)) return 'noopt'
        sel.value = c
        sel.dispatchEvent(new Event('change'))
        return 'ok'
      }, c)
      await w(120)
      o.clicks.push(c + ':' + ok)
    }
    o.clickState = await st()
    o.note = await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const { runCommand } = await import('ky/src/commands.js')
      const ins = runCommand('note:s1')
      await new Promise(r => setTimeout(r, 300))
      const inner = !!app.activeInner
      const r1 = runCommand('h2')
      await new Promise(r => setTimeout(r, 100))
      document.activeElement && document.activeElement.blur()
      const r2 = runCommand('h1')
      await new Promise(r => setTimeout(r, 100))
      return { ins, inner, r1, r2 }
    })
    o.noteState = await st()
    await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      app.activeInner && (await import('ky/src/notes.js').catch(() => null))
      document.querySelector('.ProseMirror') && app.view.focus()
    })
    await p.keyboard.press('Escape')
    await w(100)
    await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const { TextSelection } = await import('prosemirror-state')
      const v = app.view
      v.dispatch(v.state.tr.setSelection(TextSelection.atEnd(v.state.doc)))
      v.focus()
    })
    await p.keyboard.type(' נוסף', { delay: 30 })
    await w(300)
    o.after = await st()
    r[mode] = o
  }
  // פתיחה מבחוץ ("פתח באמצעות"): הפעלה עם ‎?open=<id>, ואחר כך קובץ שנשלח לחלון הפתוח דרך open/inbox.js – עם אישור בכותרת
  const fs = require('fs'),
    path = require('path')
  const dir = '/tmp/ky211-' + Date.now()
  fs.mkdirSync(dir + '/open', { recursive: true })
  fs.copyFileSync(html, dir + '/KtavYad.html')
  const fx = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/wordstyles.docx')).toString('base64')
  const put = (id, name) =>
    fs.writeFileSync(dir + '/open/' + id + '.js', 'window.__kyOpen=' + JSON.stringify({ name, b64: fx }) + ';')
  put('a1', 'מסמך א.docx')
  put('a2', 'מסמך ב.docx')
  fs.writeFileSync(dir + '/open/inbox.js', 'window.__kyInbox=[];')
  await p.goto(require('url').pathToFileURL(path.resolve(dir, 'KtavYad.html')).href + '?open=a1')
  await opened(p, 3500)
  const tabs = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      return {
        tabs: app.tabs.map(t => t.meta.title),
        active: app.tab.meta.title,
        word: !!app.tab.meta.word,
        title: document.title
      }
    })
  r.cold = await tabs()
  fs.writeFileSync(
    dir + '/open/inbox.js',
    'window.__kyInbox=' + JSON.stringify([{ id: 'a2', word: false, t: Math.floor(Date.now() / 1000) }]) + ';'
  )
  let ack = null
  for (let i = 0; i < 40 && !ack; i++) {
    await w(100)
    const t = await p.evaluate(() => document.title)
    if (/ ·a2$/.test(t)) ack = t
  }
  await w(800)
  r.inbox = await tabs()
  r.ack = !!ack
  await w(3000)
  r.titleAfter = await p.evaluate(() => document.title)
  r.wordHead = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { runCommand } = await import('ky/src/commands.js')
    const out = []
    for (const c of ['h1', 'h2', 'style_body']) out.push(c + ':' + runCommand(c))
    return {
      out,
      errors: app.errors.length,
      errToast: [...document.querySelectorAll('.toast')]
        .map(t => t.textContent)
        .filter(t => /שגיאה/.test(t))
        .join('|')
    }
  })
  fs.rmSync(dir, { recursive: true, force: true })
  console.log(JSON.stringify(r, null, 1))
  if (errs.length) console.log('ERRORS', errs)
  await b.close()
})()
