// "כתיבה על הדף" מוסתרת כברירת מחדל: לא בבורר התבניות, לא ברצועה; בהגדרה – אפשרות בסוף בורר התבניות
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const opt = () => document.querySelector('.tpl-sel option[value="__onpage"]')
const ribbonBtn = () => {
  const b = document.querySelector('.rb[data-cmd="view_onpage"]')
  return b ? getComputedStyle(b).display !== 'none' : null
}
app.prefs.ribbonTab = 'view'
app.emit('ribbon')
await w(300)
const o = { pref: app.prefs.onPageUI, optHidden: opt()?.hidden, ribbon: ribbonBtn() }
app.prefs.onPageUI = true
app.applyTheme()
app.emit('onpage-ui')
await w(200)
o.on = { optHidden: opt()?.hidden, label: opt()?.textContent, ribbon: ribbonBtn() }
app.prefs.onPageUI = false
app.applyTheme()
app.emit('onpage-ui')
return o
