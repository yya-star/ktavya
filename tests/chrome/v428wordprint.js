// ההדפסה הולכת אחרי חלונית העימוד, מול המפעיל עצמו: מסמך Word ותבנית "Word" יוצאים כ־PDF של המנוע, גם בתצוגה מקדימה, בטווח
// עמודים, בכמה עמודים על דף ובחוברת; תבנית אחרת שנבחרה בחלונית היא שמודפסת.
// usage: node v428wordprint.js <KtavYad.html>   (דרוש go)
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process')
const w = ms => new Promise(r => setTimeout(r, ms))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ky428-')),
  home = path.join(root, 'home'),
  build = path.join(root, 'build'),
  bin = path.join(build, process.platform === 'win32' ? 'ktsrv.exe' : 'ktsrv')
for (const d of [home, build]) fs.mkdirSync(d, { recursive: true })
const go = path.join(__dirname, '../../source/windows-exe-go')
for (const n of fs.readdirSync(go))
  if (/\.(go|mod|sum|png|ico)$|^word-pages/.test(n)) fs.copyFileSync(path.join(go, n), path.join(build, n))
fs.copyFileSync(process.argv[2], path.join(build, 'KtavYad.html'))
try {
  execFileSync('go', ['build', '-o', bin, '.'], {
    cwd: build,
    stdio: 'pipe',
    env: { ...process.env, CGO_ENABLED: '0' }
  })
} catch (e) {
  console.log(JSON.stringify({ skip: 'go build failed: ' + String(e.message).split('\n')[0] }))
  process.exit(0)
}
const env = {
  ...process.env,
  KTAVYA_HOME_BASE: home,
  KTAVYA_PORT: String(48010 + Math.floor(Math.random() * 15)),
  KTAVYA_GRACE_MS: '1500',
  KTAVYA_FIRST_MS: '60000'
}
const start = args =>
  new Promise((res, rej) => {
    const p = spawn(bin, ['--serve-only', ...args], { env })
    let out = ''
    p.stdout.on('data', d => {
      const m = (out += d).match(/KTAVYA_URL=(\S+)/)
      if (m) res({ p, url: m[1] })
    })
    p.on('exit', c => rej(Error('exit ' + c + ' ' + out)))
  })
const visit = async (browser, file, run) => {
  const p = await browser.newPage(),
    errors = []
  p.on('dialog', d => d.accept().catch(() => {}))
  p.on('pageerror', e => errors.push(String(e).slice(0, 150)))
  p.seenErrors = []
  p.on('console', m => m.type() === 'error' && p.seenErrors.push(m.text().slice(0, 120)))
  const s = await start([file])
  await p.goto(s.url, { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  // הקובץ הזה עצמו: לפניו יכול להיפתח המסמך מהפעם הקודמת, ובמסמך Word "זה לצד זה" הוא דבר אחר
  await p.waitForFunction(
    async name => (window.__app = (await import('ky/src/ctx.js')).app).tab?.fileName === name,
    {},
    path.basename(file)
  )
  await p.evaluate(async () => {
    window.__prints = 0
    window.print = () => window.__prints++
    // הדף אינו רשאי לקרוא כתובת blob: ב־fetch, ולכן הקובץ נשמר כשנוצרת לו כתובת
    const make = URL.createObjectURL
    URL.createObjectURL = x => {
      if (x.type === 'application/pdf') window.__pdf = x
      return make.call(URL, x)
    }
    window.__app.prefs.printVia = 'pdf' // ה־PDF מוצג ברושם, ולא נשלח לחלון ההדפסה
    window.__key = async () => (await import('ky/src/ui/pages/templatepages.js')).currentPrintKey()
  })
  const out = await run(p)
  out.errors = errors
  await p.close()
  s.p.kill()
  await w(300)
  return out
}
/** העמודים של העימוד התורני. כשהם לא מופיעים, השגיאה אומרת באיזה שלב ומה הוצג */
const bookPages = async (p, step) => {
  try {
    await p.waitForSelector('.pages-wrap .page')
  } catch {
    const look = () =>
      p.evaluate(async () => {
        const { services } = await import('ky/src/ctx/services.js'),
          { running, again, partial, total, result, wait } = services.pv.state,
          { view, outline, paneRefresh, writeLayout } = window.__app.prefs,
          wrap = document.querySelector('.pages-wrap'),
          texts = q => [...document.querySelectorAll(q)].map(x => x.textContent.slice(0, 50))
        return {
          state: { running, again, partial, total, wait, result: !!result },
          prefs: { view, outline, paneRefresh, writeLayout, template: document.querySelector('.tpl-sel')?.value },
          pane: {
            hidden: !!wrap?.closest('.hidden'),
            shells: wrap?.childElementCount,
            text: wrap?.textContent.slice(0, 60)
          },
          page: {
            visible: document.visibilityState,
            fonts: document.fonts.status,
            size: window.__app.view.state.doc.content.size,
            tabs: window.__app.tabs.map(t => t.fileName)
          },
          busy: texts('.layout-busy, .pv-refresh.stale'),
          toasts: texts('.toast, .alert-bar')
        }
      })
    const seen = await look()
    // עימוד שלא התחיל בכלל, או כזה שנכשל: האם בלחיצה על הרענון הוא עובד
    await p.evaluate(() => document.querySelector('.pv-refresh').click())
    await w(5000)
    const again = await look()
    // הדיווח של run-all מציג רק את תחילת כל שורה, ולכן כל פרט בשורה משלו
    const lines = Object.entries({ errors: p.seenErrors, ...seen, refreshed: [again.state, again.pane] })
    throw Object.assign(Error(step), { seen: Object.fromEntries(lines.map(([k, v]) => [k, JSON.stringify(v)])) })
  }
}
const print = async p => {
  await p.evaluate(() => void window.__app.ui.print())
  await p.waitForSelector('.pdf-preview .pdf-frame[src^="blob:"]')
  return p.evaluate(async () => {
    const pdf = new TextDecoder('latin1').decode(await window.__pdf.arrayBuffer())
    document.querySelector('.pdf-preview .dlg-foot .btn:last-child').click()
    return pdf.startsWith('%PDF') && +pdf.match(/\/Count (\d+)/)?.[1]
  })
}
/** תיבת "אפשרויות הדפסה": עמוד 2 בלבד, ואז שני עמודים על דף */
const arranged = async p => {
  const go = async change => {
    await p.evaluate(async () => (await import('ky/src/ui/pages/printoptions.js')).printOptions())
    await p.waitForFunction(() => /יודפס/.test(document.querySelector('.po-status')?.textContent))
    await p.evaluate(change)
    const before = await p.evaluate(() => (window.__app.prefs.printVia = '') || window.__prints)
    await p.evaluate(() => document.querySelector('.print-options .pri').click())
    await p.waitForFunction(n => window.__prints > n, {}, before)
    return p.evaluate(() => {
      const root = document.getElementById('print-root'),
        seen = [root.querySelectorAll('.wp-print').length, root.querySelectorAll('.wp-print img').length]
      window.dispatchEvent(new Event('afterprint'))
      window.__app.prefs.printVia = 'pdf'
      return seen
    })
  }
  return {
    second: await go(() => {
      const r = document.querySelector('.print-options input[placeholder="1,3,5-8"]')
      r.value = '2'
      r.dispatchEvent(new Event('input'))
    }),
    twoOnSheet: await go(() => {
      const s = [...document.querySelectorAll('.print-options select')].find(x => x.options[1]?.text === '2 עמודים')
      s.value = '2'
      s.dispatchEvent(new Event('change'))
    }),
    booklet: await p.evaluate(async () => {
      const { beforeNextPrint } = await import('ky/src/ui/pages/pdfprint.js'),
        { imposeBooklet } = await import('ky/src/ui/pages/booklet.js')
      beforeNextPrint(root => imposeBooklet(root, { rtl: true, paper: 'a4', sheets: 0, creep: 0 }))
      window.__app.prefs.printVia = ''
      await (await import('ky/src/ui/pages/printmode.js')).printCurrent()
      const seen = [...document.getElementById('print-root').children]
        .filter(x => x.tagName !== 'STYLE')
        .map(x => x.querySelectorAll('.wp-print img').length)
      window.dispatchEvent(new Event('afterprint'))
      window.__app.prefs.printVia = 'pdf'
      return seen
    })
  }
}
const preview = async p => {
  await p.evaluate(async () => (await import('ky/src/commands.js')).runCommand('print_preview'))
  await p.waitForFunction(() => document.querySelector('.pp-dlg .pri')?.disabled === false)
  return p.evaluate(() => {
    const d = document.querySelector('.pp-dlg'),
      seen = [d.querySelector('.pp-info').textContent.split(' · ')[0], d.querySelectorAll('.pp-sheet img').length]
    d.querySelector('.dlg-foot .btn:last-child').click()
    return seen
  })
}
;(async () => {
  const out = {},
    docx = path.join(root, 'מסמך.docx'),
    ktav = path.join(root, 'חיבור.ktav')
  fs.copyFileSync(path.join(__dirname, '../fixtures/wordmode/parted.docx'), docx)
  fs.copyFileSync(path.join(__dirname, '../../examples/large.ktav'), ktav)
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-component-update'],
    headless: true,
    defaultViewport: { width: 1300, height: 800 },
    userDataDir: path.join(root, 'chrome')
  })
  out.word = await visit(browser, docx, async p => {
    const r = { key: await p.evaluate(() => window.__key()), pages: await print(p) }
    r.preview = await preview(p)
    r.arranged = await arranged(p)
    await p.evaluate(async () => {
      window.__app.prefs.wordLayout = true
      await (await import('ky/src/ui/pages/wordlayout.js')).toggle()
    })
    r.besideLayout = await p.evaluate(
      async () => (await window.__key()) === document.querySelector('.wl-pane select').value
    )
    return r
  })
  out.book = await visit(browser, ktav, async p => {
    await p.evaluate(() => window.__app.ui.setView('split'))
    await bookPages(p, 'פתיחה')
    const own = await p.evaluate(() => document.querySelector('.tpl-sel').value)
    await p.select('.tpl-sel', '__word')
    await p.waitForSelector('.wp-shell canvas')
    const shown = await p.$$eval('.wp-shell', x => x.length)
    const r = { key: await p.evaluate(() => window.__key()), allPages: (await print(p)) === shown }
    await p.evaluate(() => window.__app.ui.setView('write')) // חלונית סגורה: הבחירה האחרונה
    r.closedPane = await p.evaluate(() => window.__key())
    await p.evaluate(() => window.__app.ui.setView('split'))
    await p.select('.tpl-sel', own)
    await bookPages(p, 'חזרה')
    r.otherKey = (await p.evaluate(() => window.__key())) === own
    await p.evaluate(() => {
      window.__app.prefs.printVia = ''
      return window.__app.ui.print()
    })
    await p.waitForFunction(() => window.__prints > 0)
    r.other = await p.evaluate(() => {
      const pages = [...document.querySelectorAll('#print-root .page')]
      return pages.length > 0 && !pages.some(x => x.classList.contains('wp-print'))
    })
    return r
  })
  await browser.close()
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  console.log(JSON.stringify(out, null, 1))
  process.exit(0)
})().catch(e => {
  console.log(JSON.stringify({ error: String(e).slice(0, 300), ...e.seen }, null, 1))
  process.exit(1)
})
