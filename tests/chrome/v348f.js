// משוב לבודקים: לשונית בחלונית הצד – הדבקת תמונה מקבלת מספר עוקב והסימון נכנס לטקסט; הוספה, שמירה וייצוא ל־HTML
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { example } = await import('ky/src/doc/examples.js')
const { feedbackHtml } = await import('ky/src/ui/shell/feedbackpane.js')
const e = example('writing')
F.addTab(F.makeTab(e.doc, e.meta))
await w(500)
app.ui.sidePane('feedback')
await w(300)
const o = {}
o.tab = [...document.querySelectorAll('.ol-tab')].some(b => b.textContent === 'משוב' && b.classList.contains('active'))
const box = document.querySelector('.fb-text')
box.focus()
box.value = 'הכפתור לא ברור '
box.setSelectionRange(box.value.length, box.value.length)
const png = async color => {
  const c = document.createElement('canvas')
  c.width = c.height = 20
  const g = c.getContext('2d')
  g.fillStyle = color
  g.fillRect(0, 0, 20, 20)
  return new File([await new Promise(r => c.toBlob(r, 'image/png'))], 'a.png', { type: 'image/png' })
}
for (const color of ['red', 'blue']) {
  const dt = new DataTransfer()
  dt.items.add(await png(color))
  box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  await w(300)
}
o.text = box.value
o.pending = document.querySelectorAll('.fb-shots .fb-shot').length
;[...document.querySelectorAll('.fb-bar button')].find(b => b.textContent === 'הוספה').click()
await w(200)
o.entries = document.querySelectorAll('.fb-entry').length
o.captions = [...document.querySelectorAll('.fb-entry figcaption')].map(f => f.textContent)
const d = JSON.parse(app.disk.on ? '' : localStorage.getItem('ktav-feedback'))
const html = feedbackHtml(d)
o.html = html.includes('הכפתור לא ברור') && (html.match(/<img /g) || []).length === 2 && html.includes('תמונה 2')
o.boxCleared = document.querySelector('.fb-text').value === ''
// כשהאחסון מלא: התמונה לא נשמרת ולא נשארת, והמשתמש מקבל הודעה
const box2 = document.querySelector('.fb-text')
const setItem = Storage.prototype.setItem
let toast = ''
const origToast = app.toast
app.toast = m => (toast = m)
Storage.prototype.setItem = function () {
  throw new DOMException('full', 'QuotaExceededError')
}
const dt = new DataTransfer()
dt.items.add(await png('green'))
box2.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
await w(300)
Storage.prototype.setItem = setItem
app.toast = origToast
o.full = {
  toast: toast.startsWith('אין מקום'),
  pending: document.querySelectorAll('.fb-shots .fb-shot').length - 2,
  text: box2.value
}
return o
