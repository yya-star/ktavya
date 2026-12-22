// כפתורים גלויים קטנים מ־24×24, תוויות מקושרות בחלון ההגדרות, אייקונים בלשונית "קובץ", CSS נגישות
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { runCommand } = await import('ky/src/commands.js')
const o = {}
// 19
const small = [...document.querySelectorAll('button,[role=button],.tab .x')].filter(b => {
  const r = b.getBoundingClientRect()
  const cs = getComputedStyle(b)
  return (
    r.width > 0 &&
    r.height > 0 &&
    cs.visibility !== 'hidden' &&
    (r.width < 24 || r.height < 24) &&
    r.width < 200 &&
    r.height < 200
  )
}) // פסים ארוכים (ידיות צד) – לא כפתור קטן
o.small = small.map(b => b.classList[0] || b.tagName).sort() // רק המחלקה הראשונה (savestate ok/dirty – לפי מצב השמירה)
// 21
document.querySelector('.rtab[data-tab=file]')?.click() ||
  [...document.querySelectorAll('.rtab')].find(t => t.textContent.trim() === 'קובץ')?.click()
await w(200)
o.fileUnicode = [...document.querySelectorAll('.rgroup .ic')]
  .filter(i => i.offsetParent && !i.querySelector('svg') && /[⧉✕⏻≍⇩⇧✓]/.test(i.textContent))
  .map(i => i.textContent)
// 20
runCommand('settings')
await w(400)
const d = document.querySelector('.dlg')
const ls = [...d.querySelectorAll('label.l[id]')]
o.labels = ls.length
o.linked = ls.filter(l => d.querySelector('[aria-labelledby="' + l.id + '"]')).length
document.querySelector('.dlg-foot button')?.click()
await w(100)
// 22
o.a11yCss = [...document.styleSheets].some(s => {
  try {
    return [...s.cssRules].some(r => r.conditionText?.includes('forced-colors'))
  } catch (e) {
    return false
  }
})
o.errors = app.errors.length
return o
