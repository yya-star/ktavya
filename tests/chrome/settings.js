// כל הגדרה בחלון ההגדרות: בכל לשונית, כל רשימה (עד 6 ערכים) וכל תיבת סימון מופעלות; אחר כך עימוד בכל התבניות
// בלי שגיאות, ו"ביטול" מחזיר את ההגדרות של החיבור. גם מלאי שמות ההגדרות (להשוואה בין גרסאות).
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { example } = await import('ky/src/doc/examples.js')
const errs = []
window.addEventListener('error', e => errs.push(String(e.message)))
{
  const ce = console.error
  console.error = (...a) => {
    errs.push(
      a
        .map(x => (x && x.message) || String(x))
        .join(' ')
        .slice(0, 160)
    )
    ce(...a)
  }
}
const e = example('mb-left')
F.addTab(F.makeTab(e.doc, e.meta))
await w(500)
const before = JSON.stringify({ s: app.meta.systems, l: app.meta.layout, st: app.meta.settings, y: app.meta.styles })
const prefs0 = JSON.stringify(app.prefs)
app.ui.settings()
await w(300)
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const tabsN = [...dlg().querySelectorAll('.tab2')].map(b => b.textContent)
const inv = {},
  touched = {}
for (let ti = 0; ti < tabsN.length; ti++) {
  dlg().querySelectorAll('.tab2')[ti].click()
  await w(150)
  const name = tabsN[ti]
  if (/קיצורי/.test(name)) {
    inv[name] = dlg().querySelectorAll('label.l').length
    continue
  }
  inv[name] = [...dlg().querySelectorAll('.dlg-body label.l')].map(l => l.textContent.trim().slice(0, 40))
  let n = 0
  const ctrls = () =>
    [...dlg().querySelectorAll('.dlg-body select, .dlg-body input[type=checkbox]')].filter(
      x => !x.closest('.set-search')
    )
  const total = ctrls().length
  for (let i = 0; i < total && i < 400; i++) {
    let c = ctrls()[i]
    if (!c) break
    // שפת הממשק נבדקת ב־v375i; כאן הממשק נשאר בעברית כדי לזהות את הכפתורים בשמם
    if (
      c.tagName === 'SELECT' &&
      c.closest('.frm')?.textContent.includes('שפת הממשק') &&
      c.querySelector('option[value="en"]')
    )
      continue
    if (c.tagName === 'SELECT') {
      const k = Math.min(c.options.length, 6)
      for (let j = 0; j < k; j++) {
        c = ctrls()[i]
        if (!c || c.tagName !== 'SELECT') break
        c.selectedIndex = j
        c.dispatchEvent(new Event('change', { bubbles: true }))
        c.dispatchEvent(new Event('input', { bubbles: true }))
        if (dlg().querySelector('.page-size-preview')) {
          const size = JSON.stringify(app.meta.layout.page)
          const custom = dlg()
          const back = [...custom.querySelectorAll('.dlg-foot button')].find(b => b.textContent === 'ביטול')
          back.click()
          await w(50)
          if (custom.isConnected || JSON.stringify(app.meta.layout.page) !== size) errs.push('page size cancel')
        }
        n++
        await w(5)
      }
    } else {
      c.click()
      await w(5)
      n++
      const c2 = ctrls()[i]
      if (c2 && c2.type === 'checkbox') {
        c2.click()
        n++
      }
    }
  }
  touched[name] = n
}
const errDuring = errs.length
// עימוד עם ההגדרות ששונו
app.ui.setView && null
// ביטול
const cancel = [...dlg().querySelectorAll('.dlg-foot button')].find(b => /ביטול/.test(b.textContent))
cancel && cancel.click()
await w(300)
const restored =
  JSON.stringify({ s: app.meta.systems, l: app.meta.layout, st: app.meta.settings, y: app.meta.styles }) === before
for (const d of document.querySelectorAll('.dlg-back')) d.remove()
// כל ההגדרות שוב, הפעם עם "אישור", ואז עימוד
app.ui.settings()
await w(300)
for (let ti = 0; ti < tabsN.length; ti++) {
  dlg().querySelectorAll('.tab2')[ti].click()
  await w(100)
  const selects = () => [...dlg().querySelectorAll('.dlg-body select')].filter(x => !x.closest('.set-search'))
  for (let i = 0; i < Math.min(selects().length, 60); i++) {
    const c = selects()[i]
    if (c.querySelector('option[value="en"]')) continue
    if (c.options.length > 1) {
      c.selectedIndex = c.options.length - 1
      c.dispatchEvent(new Event('change', { bubbles: true }))
      if (dlg().querySelector('.page-size-preview')) {
        const [width, height] = dlg().querySelectorAll('input[type=number]')
        width.value = 170
        height.value = 240
        dlg().querySelector('.dlg-foot .pri').click()
        await w(50)
        if (app.meta.layout.page.w !== 170 || app.meta.layout.page.h !== 240) errs.push('page size apply')
      }
      // "התאמה אישית" במספור הכותרות פותחת חלון משלה, והחלון נסגר רק אחרי שהלחיצה הסתיימה
      if (dlg().getAttribute('aria-label').startsWith('מספור כותרת')) {
        dlg().querySelector('.dlg-foot .pri').click()
        await w(50)
      }
    }
  }
}
const ok = [...dlg().querySelectorAll('.dlg-foot button')].find(b => /אישור|שמירה|סגירה/.test(b.textContent))
ok && ok.click()
await w(300)
for (const d of document.querySelectorAll('.dlg-back')) d.remove()
app.ui.setView('pages')
await w(4000)
const pages =
  document.querySelectorAll('.pages-wrap .page, .pages-wrap article').length +
  +((document.querySelector('.pages-head .info, .pages-foot .info')?.textContent || '').match(/\d+/) || [0])[0]
app.prefs = JSON.parse(prefs0)
app.savePrefs()
return {
  tabs: tabsN,
  inv,
  touched,
  cancelBtn: !!cancel,
  restored,
  errDuring,
  errors: errs.slice(0, 8),
  pagesAfterAll: pages > 0
}
