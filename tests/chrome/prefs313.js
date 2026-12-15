// העדפות – ערכים שבורים מגרסאות ישנות חוזרים לברירת המחדל, בחירות תקינות נשמרות, מיגרציות רצות פעם אחת,
// סדר הקבוצות בסרגל נשמר אחרי טעינה מחדש (היה מערך עם שדות – נמחק ב־JSON), איפוס העדפות, סמל התוכנה בדף.
// usage: node prefs313.js <KtavYad.html>
const puppeteer = require('puppeteer-core')
const w = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud313p-' + Date.now()
  })
  const errs = [],
    out = {}
  const p = await b.newPage()
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  p.on('dialog', d => d.accept())
  // העדפות "ישנות" ושבורות לפני הטעינה הראשונה
  await p.goto('file://' + process.argv[2])
  await w(2000)
  await p.evaluate(() => {
    localStorage.setItem(
      'ktav-studio-prefs',
      JSON.stringify({
        theme: 'sepia',
        zoom: 'big',
        writeLayout: 'columns',
        autosaveMin: 7,
        ribbon: { hidden: ['b_bold'], order: [] },
        keys: { bold: '', italic: 'Mod-Shift-i' },
        modules: { leaflet: 'yes' },
        openTabs: 'x',
        outline: false
      })
    )
  })
  await p.reload()
  await w(2500)
  out.load = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const P = app.prefs
    return {
      theme: P.theme,
      zoom: P.zoom,
      writeLayout: P.writeLayout,
      autosaveMin: P.autosaveMin,
      hidden: P.ribbon.hidden,
      orderIsObj: !Array.isArray(P.ribbon.order),
      keys: P.keys,
      modules: P.modules,
      openTabsArr: Array.isArray(P.openTabs),
      outline: P.outline,
      ver: P.prefsVer,
      fixed: (app.prefsFixed || []).sort()
    }
  })
  // סדר קבוצות בסרגל נשמר
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.prefs.ribbon.order.home = ['g_x', 'g_y']
    app.savePrefs()
  })
  await p.reload()
  await w(2500)
  out.after = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    return {
      order: app.prefs.ribbon.order.home || null,
      fixed: app.prefsFixed || [],
      icon: document.querySelectorAll('link[rel=icon]').length
    }
  })
  // איפוס
  out.reset = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { resetPrefs, PREF_DEFAULTS } = await import('ky/src/io/storage.js')
    const tabs = app.prefs.openTabs
    resetPrefs(app.prefs)
    return {
      theme: app.prefs.theme,
      hidden: app.prefs.ribbon.hidden.length,
      tabsKept: JSON.stringify(tabs) === JSON.stringify(app.prefs.openTabs),
      def: PREF_DEFAULTS.ribbon.hidden.length
    }
  })
  const L = out.load
  out.check = {
    keptGood: L.theme === 'sepia' && L.outline === false && L.hidden[0] === 'b_bold' && L.keys.italic === 'Mod-Shift-i',
    fixedBad:
      L.zoom === 1 &&
      L.writeLayout === 'pages' &&
      L.autosaveMin === 5 &&
      L.orderIsObj &&
      JSON.stringify(L.modules) === '{}' &&
      L.openTabsArr &&
      !('bold' in L.keys),
    version: L.ver === 3,
    /* מיגרציה 3 – noteOpen למשתמש חדש */ orderPersists: JSON.stringify(out.after.order) === '["g_x","g_y"]',
    secondLoadClean: out.after.fixed.length === 0,
    icon: out.after.icon === 2,
    reset: out.reset.theme === 'light' && out.reset.hidden === 0 && out.reset.tabsKept
  }
  out.errors = errs
  console.log(JSON.stringify(out, null, 1))
  if (Object.values(out.check).includes(false) || errs.length) process.exitCode = 1
  await b.close()
})().catch(e => {
  console.error(e)
  process.exit(1)
})
