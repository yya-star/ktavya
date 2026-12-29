// הגדרות › למפתחים: המתג מחליף מיד בין תג המראה הרגיל לתג המראה הניסיוני, וביטול הסימון מחזיר למראה הרגיל
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const media = () => [document.getElementById('ky-look')?.media, document.getElementById('ky-look-lab')?.media]
const r = { start: media(), labRules: document.getElementById('ky-look-lab')?.sheet?.cssRules.length > 10 }
app.ui.settings('dev')
await w(300)
r.tab = !!document.querySelector('.set-nav [data-topic="dev"]')
const box = () => document.querySelector('.set-content')
// לפי שם השדה: יש מתגים אחרים לפניו באותו לשונית
const labBox = () =>
  [...box().querySelectorAll('label.l')]
    .find(l => l.textContent.startsWith('מראה ניסיוני'))
    .nextElementSibling.querySelector('input')
const lab = labBox()
lab.checked = true
lab.dispatchEvent(new Event('change', { bubbles: true }))
await w(100)
r.on = { media: media(), pref: app.prefs.lookLab, bodyClass: document.body.classList.contains('look-lab') }
r.backEnabled = true
const lab2 = labBox()
lab2.checked = false
lab2.dispatchEvent(new Event('change', { bubbles: true }))
await w(100)
r.back = { media: media(), pref: app.prefs.lookLab }
document.querySelector('.dlg .x, .dlg [aria-label="סגירה"]')?.click()
return r
