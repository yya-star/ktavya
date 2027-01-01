// "עיצוב החיבור" (ui/dialogs/designform.js), הלשונית "דף": פתיחה וסגירה לא משנות דבר באף תבנית, שינוי אחד נוגע רק בשדה
// שלו, וביטול ו"שחזור המצב בפתיחה" מחזירים
const { app } = await import('ky/src/ctx.js'),
  { runCommand } = await import('ky/src/commands.js'),
  { templateList } = await import('ky/src/doc/model.js'),
  w = ms => new Promise(r => setTimeout(r, ms)),
  o = { opened: {}, changed: {}, undone: [], restored: null }
const until = async test => {
  for (let i = 0; i < 100 && !test(); i++) await w(30)
  return test()
}
const box = () => document.querySelector('.design-form-dlg'),
  open = async () => (runCommand('design_form'), until(box)),
  button = name => [...box().querySelectorAll('.dlg-foot button')].find(x => x.textContent === name),
  close = name => (button(name).click(), until(() => !box())),
  control = name => [...box().querySelectorAll('label')].find(l => l.firstChild.textContent === name)?.lastChild
const flat = (x, at = '', out = {}) => {
  if (x && typeof x === 'object') for (const k in x) flat(x[k], at ? at + '.' + k : k, out)
  else out[at] = x
  return out
}
const now = () => flat(JSON.parse(JSON.stringify(app.meta)))
const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k]).sort()
const change = (name, value) => {
  const c = control(name)
  if (c.type === 'checkbox') c.checked = value
  else c.value = value
  c.dispatchEvent(new Event('change', { bubbles: true }))
}

await app.file.newDoc('plain')
await w(500)
for (const [t] of templateList()) {
  app.ui.setTemplate(t)
  await w(150)
  const was = now()
  await open()
  const fields = box().querySelectorAll('#fields label').length
  await close('סיום')
  o.opened[t] = [fields, diff(was, now())]
}

app.ui.setTemplate('regular')
await w(150)
const first = now(),
  undo = () => runCommand('undo')
for (const [name, value] of [
  ['גודל', 'A5'],
  ['למעלה', '31'],
  ['למטה', '32'],
  ['בפנים', '33'],
  ['בחוץ', '34'],
  ['מתחלפים בין ימין לשמאל', false],
  ['כותרת עליונה', 'title'],
  ['כותרת עליונה', ''],
  ['מספר העמוד', 'top-center'],
  ['צורת המספר', 'daf']
]) {
  await open()
  const was = now()
  change(name, value)
  await w(60)
  o.changed[name + ' ' + value] = diff(was, now())
  await close('סיום')
  undo()
  await w(60)
  if (diff(first, now()).length) o.undone.push([name, diff(first, now())])
}

// מידה אחרת: הבחירה עצמה לא משנה את הדף, ומידה שאין בה מקום לטקסט לא מתקבלת
await open()
change('גודל', 'own')
o.own = [diff(first, now()), !!control('רוחב')]
change('רוחב', '165')
o.width = [app.meta.layout.page.w, app.meta.layout.page.size]
change('בפנים', '80')
change('רוחב', '60')
o.narrow = [app.meta.layout.page.w, control('רוחב').value]
await close('שחזור המצב בפתיחה')
o.restored = diff(first, now())

// כותרת בשלושה אזורים: היא קובעת, והטופס לא נוגע בה
app.meta.layout.page.hfZones = { top: { odd: ['', '{שם}', ''] }, bottom: { odd: ['', '{עמוד}', ''] } }
await open()
o.zoned = ['כותרת עליונה', 'מספר העמוד', 'צורת המספר'].map(n => control(n).disabled)
await close('סיום')
return o
