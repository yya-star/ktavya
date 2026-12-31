// מתג מודולים (כשהעלון כבוי: אין בסרגל, ב־F2, בקיצורים, במסמך חדש; מופעל מההגדרות; עלון קיים נפתח ונערך),
// ואזהרת גופן מותקן בבדיקה לפני הדפסה. דרך המקשים והעכבר, בפרופיל דפדפן נקי.
const puppeteer = require('puppeteer-core')
const html = process.argv[2]
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud39-' + Date.now()
  })
  const p = (await b.pages())[0]
  p.on('dialog', d => d.accept())
  const errs = []
  p.on('pageerror', e => errs.push(String(e).slice(0, 160)))
  await p.setViewport({ width: 1400, height: 900 })
  await p.goto('file://' + html, { waitUntil: 'domcontentloaded' })
  await w(2500)
  const out = {}
  const esc = async () => {
    await p.keyboard.press('Escape')
    await w(200)
  }
  // F2: חיפוש "עלון"
  const palette = async q => {
    await p.evaluate(() => document.querySelector('.ProseMirror')?.focus())
    await p.keyboard.press('F2')
    await w(300)
    await p.keyboard.type(q)
    await w(300)
    const r = await p.evaluate(() => [...document.querySelectorAll('.pl-item')].map(x => x.textContent))
    await esc()
    return r
  }
  const newDocCats = async () => {
    await p.evaluate(() => document.querySelector('.ProseMirror')?.focus())
    await p.keyboard.down('Alt')
    await p.keyboard.press('KeyN')
    await p.keyboard.up('Alt')
    await w(400)
    const r = await p.evaluate(() => {
      const c = document.querySelector('.newdoc-cats')
      return c ? { shown: !c.hidden, cats: [...c.children].map(x => x.textContent) } : null
    })
    await esc()
    return r
  }
  const state = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const { shortcutMap, commands } = await import('ky/src/commands.js')
      return {
        tabs: [...document.querySelectorAll('.rtab, .ribbon-tabs button')]
          .map(x => x.textContent.trim())
          .filter(Boolean)
          .includes('עלון (ניסיוני)'),
        lyCmds: [...commands.values()].filter(c => c.group === 'עלון').length,
        lyKeys: Object.values(shortcutMap()).filter(id => /^ly_|new_leaflet|new_ad/.test(id)).length
      }
    })
  // ---- 1. ברירת מחדל: מופעל; ומה נשאר כשמכבים
  out.byDefault = { newdoc: await newDocCats(), ...(await state()) }
  await p.evaluate(async () => {
    const M = await import('ky/src/app/modules.js')
    M.setModule('leaflet', false)
  })
  await w(300)
  out.off = {
    palette: (await palette('עלון חדש')).filter(t => t.includes('עלון חדש')).length,
    newdoc: await newDocCats(),
    ...(await state())
  }
  // ---- 2. הפעלה מההגדרות (לחיצה על תיבת הסימון)
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.ui.settings('ui')
  })
  await w(400)
  out.settingsRow = await p.evaluate(() => {
    const l = [...document.querySelectorAll('.dlg label.l')].find(x => x.textContent.includes('עלונים'))
    if (!l) return false
    const box = l.nextElementSibling.querySelector('input[type=checkbox]')
    box.scrollIntoView()
    const r = box.getBoundingClientRect()
    window.__box = [r.x + r.width / 2, r.y + r.height / 2]
    return !box.checked
  })
  const [bx, by] = await p.evaluate(() => window.__box)
  await p.mouse.click(bx, by)
  await w(200)
  await p.evaluate(() =>
    [...document.querySelectorAll('.dlg button')].find(x => x.textContent.trim() === 'סגירה')?.click()
  )
  await w(300)
  out.on = {
    palette: (await palette('עלון חדש')).filter(t => t.includes('עלון חדש')).length,
    newdoc: await newDocCats(),
    ...(await state()),
    saved: await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      return app.prefs.modules?.leaflet === true
    })
  }
  // ---- 3. כיבוי שוב, ועלון קיים עדיין נפתח ונערך
  const r3 = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const M = await import('ky/src/app/modules.js')
    const { runCommand, commands } = await import('ky/src/commands.js')
    M.setModule('leaflet', false)
    const { openLeaflet } = await import('ky/src/ui/leaflet/newdoc.js')
    openLeaflet('blank')
    await new Promise(r => setTimeout(r, 600))
    const before = app.meta.leaflet.frames.length
    const ok = runCommand('ly_text')
    await new Promise(r => setTimeout(r, 300))
    const after = app.meta.leaflet.frames.length
    return {
      isLeaflet: !!app.meta.leaflet,
      lyText: ok && after === before + 1,
      newHidden: !commands.get('new_leaflet'),
      tab: [...document.querySelectorAll('.rtab, .ribbon-tabs button')].some(
        x => x.textContent.trim() === 'עלון (ניסיוני)'
      )
    }
  })
  out.leafletDocWhileOff = r3
  // ---- 4. אזהרת גופן מותקן
  out.font = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const F = await import('ky/src/io/fileops.js')
    F.newDoc ? F.newDoc() : app.file.newDoc('default')
    await new Promise(r => setTimeout(r, 500))
    const pf = await import('ky/src/ui/pages/preflight.js')
    const has = async () => (await pf.collect()).filter(i => i.sev === 'info' && i.kind === 'גופן').map(i => i.msg)
    const base = await has()
    app.meta.styles.para.body.font = 'DejaVu Sans'
    app.metaChanged()
    await new Promise(r => setTimeout(r, 300))
    const inst = await has()
    return {
      embeddedOnly: base.length === 0,
      installedWarn: inst.length === 1 && inst[0].includes('DejaVu Sans') && inst[0].includes('רישיון')
    }
  })
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})()
