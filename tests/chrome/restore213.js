// בפתיחה חוזרת (סגירת הדפדפן ופתיחה מחדש) חוזרים כל החיבורים שהיו פתוחים, גם מסמך Word עם החבילה המקורית שלו (כדי ש־Ctrl+S יישמר ל־‎.docx);
// ואם המפעיל מדווח על הפעלה חוזרת (run>1) אבל כל הנתונים נמחקו – מוצגת הודעה שהדפדפן מוחק את נתוני התוכנה.
const puppeteer = require('puppeteer-core')
const fs = require('fs'),
  path = require('path')
;(async () => {
  const html = process.argv[2],
    ud = '/tmp/ud213-' + Date.now(),
    exe = process.env.CHROME || '/usr/bin/google-chrome'
  const launch = u =>
    puppeteer.launch({
      executablePath: exe,
      args: ['--no-sandbox', '--allow-file-access-from-files'],
      headless: true,
      userDataDir: u
    })
  const w = ms => new Promise(r => setTimeout(r, ms))
  const fx = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/wordstyles.docx')).toString('base64')
  const st = p =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      return {
        tabs: app.tabs.map(
          t => t.meta.title + (t.meta.word ? (t.wordPkg ? ' [Word+חבילה]' : ' [Word בלי חבילה]') : '')
        ),
        active: app.tab.meta.title,
        wiped: !!app.storageWiped,
        toast: [...document.querySelectorAll('.toast')].some(t => /מוחק את נתוני כתביא/.test(t.textContent))
      }
    })
  const r = {}
  let b = await launch(ud),
    p = await b.newPage()
  await p.goto('file://' + html + '?run=1')
  await w(2500)
  await p.evaluate(async fx => {
    const F = await import('ky/src/io/fileops.js')
    document.execCommand('insertText', false, 'טקסט')
    await new Promise(r => setTimeout(r, 1200))
    const bin = atob(fx),
      u = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
    await F.openWord(new File([u], 'מסמך.docx'))
    await new Promise(r => setTimeout(r, 1500))
  }, fx)
  r.first = await st(p)
  await b.close()
  b = await launch(ud)
  p = await b.newPage()
  await p.goto('file://' + html + '?run=2')
  await w(3000)
  r.reopened = await st(p)
  r.saveWord = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { writeWordDocx } = await import('ky/src/word/wordmode.js')
    try {
      const x = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)
      return x.bytes.length > 1000
    } catch (e) {
      return 'ERR ' + e.message
    }
  })
  await b.close()
  b = await launch(ud + '-wiped')
  p = await b.newPage()
  await p.goto('file://' + html + '?run=5')
  await w(3000)
  r.wiped = await st(p)
  // פתיחה בלי חיבורים קודמים כשהתצוגה האחרונה הייתה "עמודים" בלבד: חיבור חדש בחלון הכתיבה, והקלדה נכנסת לפסקה הריקה
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.prefs.view = 'pages'
    app.prefs.openTabs = ['none']
    app.savePrefs()
  })
  await p.goto('file://' + html)
  await w(3000)
  await p.keyboard.type('שלום', { delay: 30 })
  await w(300)
  r.fresh = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const a = []
    app.view.state.doc.forEach(n => a.push(n.type.name + ':' + n.textContent))
    return { view: app.prefs.view, blocks: a.join(' | ') }
  })
  await b.close()
  console.log(JSON.stringify(r, null, 1))
})()
