// הגדרות › עיצוב הממשק: המתג מחליף מיד בין תג המראה הרגיל לתג המראה הניסיוני, והכפתור מחזיר למראה הרגיל
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const media = () => [document.getElementById('ky-look')?.media, document.getElementById('ky-look-lab')?.media]
const r = { start: media(), labRules: document.getElementById('ky-look-lab')?.sheet?.cssRules.length > 10 }
app.ui.settings('look')
await w(300)
r.tab = !!document.querySelector('.set-nav [data-topic="look"]')
const box = () => document.querySelector('.set-content')
const lab = box().querySelector('input[type=checkbox]')
lab.checked = true
lab.dispatchEvent(new Event('change', { bubbles: true }))
await w(100)
r.on = { media: media(), pref: app.prefs.lookLab, bodyClass: document.body.classList.contains('look-lab') }
const back = [...box().querySelectorAll('button')].find(b => b.textContent === 'חזרה למראה הרגיל')
r.backEnabled = !back.disabled
back.click()
await w(100)
r.back = { media: media(), pref: app.prefs.lookLab }
document.querySelector('.dlg .x, .dlg [aria-label="סגירה"]')?.click()
return r
