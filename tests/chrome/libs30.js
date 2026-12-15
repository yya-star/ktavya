// ספריות עזר – Floating UI (תפריטים לא נחתכים בקצה), SortableJS (גרירה לסידור), Fuse.js (F2 סלחני)
const puppeteer = require('puppeteer-core')
;(async () => {
  const html = process.argv[2]
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    userDataDir: '/tmp/ud30l-' + Date.now()
  })
  const p = await b.newPage()
  await p.setViewport({ width: 1300, height: 800 })
  const errs = []
  p.on('pageerror', e => errs.push(String(e)))
  await p.goto('file://' + html)
  await new Promise(r => setTimeout(r, 2500))
  // העלון הוא מודול כבוי כברירת מחדל – מפעילים אותו לבדיקה
  await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    app.prefs.modules = { leaflet: true }
    app.savePrefs()
    app.emit('ribbon')
  })
  const r = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    const { menu, closeMenu } = await import('ky/src/ui/dom.js')
    const w = ms => new Promise(r => setTimeout(r, ms))
    const out = {}
    // תפריט ליד הקצה התחתון-שמאלי נשאר בתוך המסך
    const items = Array.from({ length: 30 }, (_, i) => ({ label: 'פריט ' + i, run: () => {} }))
    const m = menu({ x: 20, y: 780 }, items)
    await w(200)
    const r = m.getBoundingClientRect()
    out.menuInside = r.left >= 0 && r.top >= 0 && r.right <= 1300 && r.bottom <= 800
    closeMenu()
    // F2: התאמה מדויקת קודם, וגם שגיאת הקלדה מוצאת
    const { openPalette } = await import('ky/src/ui/shell/palette.js')
    const q = async t => {
      openPalette()
      await w(100)
      const i = document.querySelector('.palette input')
      i.value = t
      i.dispatchEvent(new Event('input'))
      await w(100)
      const n = [...document.querySelectorAll('.pl-item span:nth-child(2)')].slice(0, 5).map(x => x.textContent)
      document.querySelector('.dlg-back').remove()
      return n
    }
    out.exact = (await q('הדגשה'))[0]
    out.typo = (await q('הדגשא')).some(x => x.includes('הדגש'))
    out.typo2 = (await q('מסגרת טקסת')).some(x => x.includes('מסגרת טקסט'))
    // סרגל הגישה המהירה מההעדפות
    out.qa = [...document.querySelectorAll('.qa-cmds > *')].map(x => x.dataset.cmd || '|')
    app.prefs.qa = ['save', 'open', '|', 'print']
    app.emit('qa')
    await w(50)
    out.qa2 = [...document.querySelectorAll('.qa-cmds > *')].map(x => x.dataset.cmd || '|')
    app.prefs.qa = null
    app.emit('qa')
    await w(50)
    // הגדרות: ידיות גרירה במדורים, בקבוצות הסרגל וברשימת הגישה המהירה
    app.ui.settings('layout')
    await w(300)
    out.secHandles = document.querySelectorAll('.sec-list .sc-drag').length
    ;[...document.querySelectorAll('.tab2')].find(t => t.textContent === 'ממשק וסרגל').click()
    await w(300)
    out.qaRows = document.querySelectorAll('.qa-cust .qa-row').length
    out.ribbonHandles = document.querySelectorAll('.rc-acc .rc-grp .sc-drag').length >= 3 // לשונית אחת בכל פעם
    out.errors = app.errors.length
    return out
  })
  // גרירה אמיתית בעכבר: שורה ראשונה בגישה המהירה (בהגדרות) לסוף הרשימה
  const pos = await p.evaluate(() => {
    // התוכן של חלון ההגדרות נגלל בתוך החלון – מביאים את הרשימה לאמצע לפני הגרירה
    document.querySelector('.qa-cust').scrollIntoView({ block: 'center' })
    const rows = [...document.querySelectorAll('.qa-cust .qa-row')]
    const a = rows[0].querySelector('.sc-drag').getBoundingClientRect(),
      z = rows.at(-1).getBoundingClientRect()
    return { x: a.x + a.width / 2, y: a.y + a.height / 2, ty: z.y + z.height - 2 }
  })
  await p.mouse.move(pos.x, pos.y)
  await p.mouse.down()
  for (let i = 1; i <= 15; i++) {
    await p.mouse.move(pos.x, pos.y + ((pos.ty - pos.y) * i) / 15)
    await new Promise(r => setTimeout(r, 30))
  }
  await p.mouse.up()
  await new Promise(r => setTimeout(r, 400))
  const r2 = await p.evaluate(async () => {
    const { app } = await import('ky/src/ctx.js')
    return { qaAfterDrag: app.prefs.qa }
  })
  console.log(JSON.stringify({ ...r, ...r2 }, null, 1))
  if (errs.length) console.log('ERRORS', errs)
  await b.close()
})()
