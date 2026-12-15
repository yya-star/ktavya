// מסכי ההגדרות – מערכות הערות (רשימה וטופס) והתאמת הסרגל (לשונית אחת, קבוצות כאקורדיון). דרך העכבר, כמו המשתמש.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { example } = await import('ky/src/doc/examples.js')
const e = example('mb-left')
F.addTab(F.makeTab(e.doc, e.meta))
await w(400)
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const out = {}
app.ui.settings()
await w(300)
;[...dlg().querySelectorAll('.tab2')].find(t => t.textContent === 'מערכות הערות').click()
await w(200)
out.items = [...dlg().querySelectorAll('.sys-item b')].map(x => x.textContent)
out.cols = dlg().querySelectorAll('.tbl th').length // הטבלה הישנה נעלמה
dlg().querySelectorAll('.sys-item')[1].click()
await w(150)
out.cur = dlg().querySelector('.sys-item.cur b').textContent
const nameIn = dlg().querySelector('.sys-form input[type=text]')
nameIn.value = 'הרחבה חדשה'
nameIn.dispatchEvent(new Event('change'))
await w(150)
out.renamedInList = dlg().querySelector('.sys-item.cur b').textContent
out.renamedInMeta = app.meta.systems[1].name
dlg().querySelectorAll('.sys-item.cur .sys-ord button')[1].click()
await w(150) // ▼
out.afterMove = app.meta.systems.map(s => s.name).slice(0, 3)
out.curAfterMove = dlg().querySelector('.sys-item.cur b').textContent
const n0 = app.meta.systems.length
dlg().querySelector('.sys-add').click()
await w(150)
out.added = app.meta.systems.length - n0
out.curNew = dlg().querySelector('.sys-item.cur b').textContent
;[...dlg().querySelectorAll('.sys-del button')][0].click()
await w(150)
out.deleted = app.meta.systems.length === n0
// המפריד של המערכת באותו טופס
out.sepInForm = [...dlg().querySelectorAll('.sys-form label.l')].some(l => l.textContent === 'מפריד')
// התאמת הסרגל
;[...dlg().querySelectorAll('.tab2')].find(t => t.textContent === 'ממשק וסרגל').click()
await w(200)
out.rcTabs = dlg().querySelectorAll('.rc-tab').length
;[...dlg().querySelectorAll('.rc-tab')].find(t => t.textContent === 'בית').click()
await w(150)
out.groupsShown = [...dlg().querySelectorAll('.rc-name')].map(b => b.childNodes[1].textContent)
// המסך נכתב מחדש – בקבוצה פתוחה רשימת כפתורים (rc-ilist), לכל כפתור תיבת "מוצג"
out.itemsBeforeOpen = dlg().querySelectorAll('.rc-ilist .rc-it').length
const font = [...dlg().querySelectorAll('.rc-name')].find(b => b.textContent.includes('גופן'))
font.click()
await w(150)
const rows = () => [...dlg().querySelectorAll('[data-g="h_font"] .rc-ilist:not(.rc-mlist) > .rc-it:not(.rc-menu)')]
out.itemsOpen = rows().filter(r => r.querySelector('input[type=checkbox]')).length
const row = () => rows().find(r => r.querySelector('.rc-nm').textContent === 'הדגשה')
row().querySelector('input').click()
await w(150)
out.boldHidden = app.prefs.ribbon.hidden.includes('mark_bold') && row().classList.contains('off')
out.counter = [...dlg().querySelectorAll('.rc-name')]
  .find(b => b.textContent.includes('גופן'))
  .querySelector('small')
  .textContent.trim()
row().querySelector('input').click()
await w(100)
out.boldBack = !app.prefs.ribbon.hidden.includes('mark_bold')
const cancel = [...dlg().querySelectorAll('.dlg-foot button')].find(b => /ביטול/.test(b.textContent))
cancel.click()
await w(200)
out.restored = app.meta.systems[1].name
for (const d of document.querySelectorAll('.dlg-back')) d.remove()
out.errors = app.errors.length
return out
