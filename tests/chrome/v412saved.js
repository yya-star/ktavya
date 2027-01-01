// חיפושים שמורים ורשימות החלפה: שמירה וטעינה, החלפה לפי הסדר וביטול אחד, פריט מגרסה חדשה, ושינוי כפול שלא דורס
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { listItems, saveItem, removeItem } = await import('ky/src/io/useritems.js')
const { changeItem, newItem } = await import('ky/src/shared/useritems.js')
const { ls } = await import('ky/src/io/disk.js')
const wait = (ms = 120) => new Promise(r => setTimeout(r, ms))
const N = schema.nodes,
  T = t => schema.text(t)
const sys = newDocMeta('').systems[0].id
addTab(
  makeTab(
    N.doc.create(null, [
      N.paragraph.create({ id: 'p1' }, [T('ענף ירוק '), N.note.create({ id: 'n1', sys }, T('ענף ואבן')), T(' ענפים')]),
      N.paragraph.create({ id: 'p2' }, T('אבן אבן'))
    ]),
    newDocMeta('שמורים')
  )
)
await wait(300)
const o = {}
const text = () => app.view.state.doc.textContent
const press = (root, name) => [...root.querySelectorAll('button')].find(b => b.textContent.trim() === name).click()
const top = () => [...document.querySelectorAll('.dlg')].at(-1)
const row = () => document.querySelector('.menu:last-of-type')
const pick = label => [...document.querySelectorAll('.menu .mi')].find(x => x.textContent.startsWith(label))
const input = (x, value) => {
  if (x.type === 'checkbox') x.checked = value
  else x.value = value
  for (const t of ['input', 'change']) x.dispatchEvent(new Event(t, { bubbles: true }))
}
const toasts = () => {
  const said = [...document.querySelectorAll('.toast')].map(t => t.textContent)
  document.querySelectorAll('.toast').forEach(t => t.remove())
  return said
}

// ---------- חיפוש שמור ----------
app.ui.find(true)
const box = document.querySelector('.findbar'),
  [q, r] = box.querySelectorAll('input[type=text]')
const openSaved = async () => {
  press(box, 'שמורים ▾')
  await wait()
}
const tick = name =>
  [...box.querySelectorAll('.fopts label')].find(l => l.textContent.trim() === name).querySelector('input')
input(q, 'ענף')
input(r, 'עלה')
input(tick('מילה שלמה'), true)
await wait(250)
await openSaved()
pick('שמירת החיפוש הזה').click()
await wait()
input(top().querySelector('input'), 'ענף שלם')
press(top(), 'אישור')
await wait()
toasts()
o.saved = (await listItems('search')).entries.map(e => [e.item.name, e.item.data])
input(q, 'אחר')
input(r, '')
input(tick('מילה שלמה'), false)
await openSaved()
pick('ענף שלם').click()
await wait(250)
o.loaded = [q.value, r.value, tick('מילה שלמה').checked, box.querySelector('.fcount').textContent]

// ---------- רשימת החלפה ----------
runCommand('replace_lists')
await wait(300)
const fields = () => [...top().querySelectorAll('.rl-row')].map(x => [...x.querySelectorAll('input')])
input(top().querySelector('.rl-top input'), 'תיקונים')
input(fields()[0][1], 'ענף')
input(fields()[0][2], 'אבן')
for (const [find, to] of [
  ['אבן', 'נהר'],
  ['ירוק', 'גדול'],
  ['(', 'x']
]) {
  press(top(), 'הוספת שורה')
  const last = fields().at(-1)
  input(last[1], find)
  input(last[2], to)
}
input(fields()[0][3], true) // מילה שלמה
input(fields()[2][0], false) // שורה כבויה
input(fields()[3][5], true) // תבנית שגויה
press(top(), 'שמירת הרשימה')
await wait()
o.list = (await listItems('replacements')).entries.map(e => [e.item.name, e.item.data])
toasts()
const before = text()
press(top(), 'החלפה בחיבור')
await wait()
o.replaced = [before, text(), toasts()]
app.view.focus()
runCommand('undo')
o.oneUndo = text() === before
// סדר אחר נותן תוצאה אחרת, ויציאה בלי שמירה שואלת
press(fields()[1][0].closest('.rl-row'), '▲')
press(top(), 'החלפה בחיבור')
await wait()
o.otherOrder = text()
runCommand('undo')
press(top(), 'סגירה')
await wait()
o.asks = top().textContent.includes('לא נשמרו')
press(top(), 'בלי שמירה')
await wait()
o.closed = !document.querySelector('.rl')

// ---------- פריט מגרסה חדשה, ושינוי כפול ----------
const newer = JSON.stringify({ ...newItem('search', 'f9', 'עתידי', { terms: [] }), v: 2 })
ls.setItem(
  'ktav-user-items',
  JSON.stringify({ ...JSON.parse(ls.getItem('ktav-user-items')), 'search/f9': newer, 'search/zz': '{' })
)
await openSaved()
o.menu = [...document.querySelectorAll('.menu .mi')].map(x => [
  x.querySelector('.mi-label')?.textContent,
  x.getAttribute('aria-disabled')
])
row()?.remove()
const mine = (await listItems('search')).entries.find(e => e.state === 'ok')
await saveItem(mine, changeItem(mine.item, { data: { find: 'מתוכנה אחרת' } }))
const copy = await saveItem(mine, changeItem(mine.item, { data: { find: 'שלי' } }))
o.both = [copy.copied, (await listItems('search')).entries.map(e => [e.item.name, e.item.data.find, e.state])]
o.staleDelete = await removeItem(mine)
o.kept = JSON.parse(ls.getItem('ktav-user-items'))['search/f9'] === newer
return o
