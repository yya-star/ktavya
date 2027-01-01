// מסך הפתיחה (startScreen): בפתיחה לא נוצר מסמך ולא נפתחות הלשוניות הקודמות, וטיוטה שלא נשמרה לקובץ
// ממשיכה להופיע מפתיחה לפתיחה עד שפותחים אותה או מסירים אותה. כל שלב – סגירה ופתיחה אמיתית של הדפדפן
const puppeteer = require('puppeteer-core')
const os = require('os'),
  path = require('path')
;(async () => {
  const url = require('url').pathToFileURL(path.resolve(process.argv[2])).href
  const userDataDir = path.join(os.tmpdir(), 'ud376s-' + Date.now())
  const w = ms => new Promise(r => setTimeout(r, ms))
  const r = {}
  const session = async (name, act, query = '') => {
    const b = await puppeteer.launch({
      executablePath: process.env.CHROME || '/usr/bin/google-chrome',
      args: ['--no-sandbox', '--allow-file-access-from-files'],
      headless: true,
      userDataDir
    })
    const p = await b.newPage()
    const errors = []
    p.on('dialog', d => d.accept())
    p.on('pageerror', e => errors.push(String(e)))
    await p.goto(url + query)
    // במחשב עמוס העלייה נמשכת יותר מההמתנה הקבועה, ואז עוד אין אף לשונית
    await p.waitForFunction(() => window.__ky?.tab, { timeout: 60000 })
    await w(2500)
    r[name] = await act(p)
    if (errors.length) r[name + 'Errors'] = errors
    await w(1500)
    await p.goto('about:blank') // סגירה תקינה (pagehide), כמו סגירת החלון
    await b.close()
  }
  const state = p =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const { store } = await import('ky/src/io/storage.js')
      return {
        screen: !!document.querySelector('.start-screen'),
        tabs: app.tabs.map(t => t.meta.title + (t.placeholder ? ' (ריק)' : '')),
        rows: [...document.querySelectorAll('.ss-session .rc-row')].map(
          x => x.querySelector('.rc-name').textContent + (x.querySelector('.ss-note') ? ' *' : '')
        ),
        recent: [...document.querySelectorAll('.ss-recent .rc-name')].map(x => x.textContent),
        openTabs: app.prefs.openTabs.length,
        kept: app.prefs.keptDrafts.length,
        drafts: (await store.allDrafts()).length
      }
    })
  const click = (p, sel) => p.evaluate(s => document.querySelector(s).click(), sel).then(() => w(700))

  await session('setup', async p => {
    // פתיחה ראשונה במחשב: המסך מוצג גם בלי היסטוריה, ו־Esc משאיר מסמך ריק
    const first = await state(p)
    await p.keyboard.press('Escape')
    await w(300)
    await p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js')
      const F = await import('ky/src/io/fileops.js')
      const { newDocMeta } = await import('ky/src/doc/model.js')
      const old = app.tab
      for (const title of ['ראשון', 'שני']) {
        F.addTab(F.makeTab(F.emptyDoc(title), newDocMeta(title), { atEnd: true }))
        app.view.dispatch(app.view.state.tr.insertText('תוכן ' + title))
        await F.saveDraft()
      }
      await F.closeTab(old, { force: true })
      app.prefs.recentFiles = [{ path: 'C:\\ספרים\\חיבור.ktav', name: 'חיבור.ktav', title: 'חיבור שמור', time: 1e12 }]
      app.savePrefs()
    })
    return { first, ...(await state(p)) }
  })
  await session('screen', async p => {
    const s = await state(p)
    s.focus = await p.evaluate(() => document.activeElement.classList.contains('ss-new'))
    return s
  })
  // סגירה ממסך הפתיחה בלי לבחור – הכול עדיין שם; פותחים אחד
  await session('openOne', async p => {
    const before = await state(p)
    await click(p, '.ss-session .rc-row')
    return { before, after: await state(p), text: await p.evaluate(() => window.__ky.view.state.doc.textContent) }
  })
  // הטיוטה שלא נפתחה עדיין מופיעה; מסמך חדש נזכר רק אחרי שכותבים בו
  await session('newDoc', async p => {
    const before = await state(p)
    await click(p, '.ss-new')
    const blank = await state(p)
    await p.keyboard.type('שלום')
    await w(1800)
    return { before, blank, typed: await state(p) }
  })
  await session('remove', async p => {
    const before = await state(p)
    await p.evaluate(() => document.querySelector('.ss-session .rc-row .btn').click())
    const removed = await state(p)
    await p.keyboard.press('Escape')
    await w(300)
    return { before, removed, escaped: await state(p) }
  })
  await session('launcher', state, '?open=zz')
  // כיבוי ההעדפה מחזיר גם את מה שחיכה במסך
  await session('off', async p => {
    await p.evaluate(() => {
      window.__ky.prefs.startScreen = false
      window.__ky.savePrefs()
    })
    return true
  })
  await session('restored', async p => {
    const s = await state(p)
    await p.evaluate(() => {
      window.__ky.prefs.startScreen = true
      window.__ky.savePrefs()
    })
    return s
  })
  await session('openAll', async p => {
    await click(p, '.ss-all')
    return state(p)
  })
  console.log(JSON.stringify(r, null, 1))
})()
