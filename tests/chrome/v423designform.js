// "עיצוב החיבור" (ui/dialogs/designform.js), הלשוניות "דף", "טקסט" ו"כותרות": פתיחה וסגירה לא משנות דבר באף תבנית, שינוי אחד נוגע רק בשדה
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
  tab = id =>
    box()
      .querySelector('#tab-' + id)
      .click(),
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
  if (c.type === 'checkbox') c.checked = value ?? !c.checked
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
  tab('page')
  const fields = [box().querySelectorAll('#fields label').length]
  tab('text')
  fields.push([...box().querySelectorAll('#fields label')].map(l => l.firstChild.textContent).join(', '))
  tab('heads')
  fields.push(box().querySelectorAll('#fields label').length)
  await close('סיום')
  o.opened[t] = [fields, diff(was, now())]
}

app.ui.setTemplate('regular')
await w(150)
const first = now(),
  undo = () => runCommand('undo')
for (const [at, name, value] of [
  ['page', 'גודל', 'A5'],
  ['page', 'למעלה', '31'],
  ['page', 'למטה', '32'],
  ['page', 'בפנים', '33'],
  ['page', 'בחוץ', '34'],
  ['page', 'מתחלפים בין ימין לשמאל', false],
  ['page', 'כותרת עליונה', 'title'],
  ['page', 'כותרת עליונה', ''],
  ['page', 'מספר העמוד', 'top-center'],
  ['page', 'צורת המספר', 'daf'],
  ['text', 'גופן', 'David'],
  ['text', 'גודל', '14'],
  ['text', 'צפיפות', 'airy'],
  ['text', 'טורים', '2'],
  ['text', 'ריווח שורות', '1.6'],
  ['text', 'רווח בין פסקאות', '5'],
  ['text', 'מספור הפסקאות', 'seif'],
  ['text', 'שורה אחרונה במרכז', null]
]) {
  await open()
  tab(at)
  const was = now()
  change(name, value)
  await w(60)
  // הצפיפות משנה את כל המדורים: מספיק לרשום אילו שדות
  const kinds = diff(was, now()).map(k => k.replace(/^layouts?\..*sections\.\d+/, 'sections'))
  o.changed[name + ' ' + value] = [...new Set(kinds)]
  await close('סיום')
  undo()
  await w(60)
  if (diff(first, now()).length) o.undone.push([name, diff(first, now())])
}

// כל רמה של כותרת לחוד. "כרגיל" מסיר את מה שנקבע ברמה
const level = n => [...box().querySelectorAll('.pick button')][n - 1].click()
o.heads = {}
for (const [n, name, value] of [
  [1, 'גופן', 'David'],
  [2, 'גודל', '20'],
  [3, 'מספור', 'perek'],
  [4, 'עיטור', 'scroll'],
  [1, 'יישור', 'justify'],
  [2, 'מתחילה', 'odd'],
  [3, 'נמוך מראש העמוד במ״מ', '25']
]) {
  await open()
  tab('heads')
  level(n)
  const was = now()
  change(name, value)
  await w(60)
  o.heads[name + ' ' + value] = diff(was, now())
  if (name === 'מתחילה') {
    change(name, 'none')
    o.noDrop = !control('נמוך מראש העמוד במ״מ')
    change(name, '')
    o.usual = diff(was, now())
    await close('שחזור המצב בפתיחה')
  } else {
    await close('סיום')
    undo()
  }
  await w(60)
  if (diff(first, now()).length) o.undone.push([name, diff(first, now())])
}
app.meta.styles.headingNumbering.hier = true
await open()
tab('heads')
o.hier = [control('מספור').disabled, control('מספור').closest('label').title]
await close('שחזור המצב בפתיחה')
app.meta.styles.headingNumbering.hier = false

// שני טורים: נפתחים השדות של הטורים
await open()
tab('text')
change('טורים', '2')
await w(60)
o.columns = {}
for (const name of ['קו בין הטורים', 'סוף הטורים באותו גובה', 'כותרות בתוך הטור']) {
  const was = now()
  change(name, null)
  await w(60)
  o.columns[name] = diff(was, now())
}
await close('שחזור המצב בפתיחה')
o.columns.restored = diff(first, now())

// מידה אחרת: הבחירה עצמה לא משנה את הדף, ומידה שאין בה מקום לטקסט לא מתקבלת
await open()
tab('page')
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
tab('page')
o.zoned = ['כותרת עליונה', 'מספר העמוד', 'צורת המספר'].map(n => control(n).disabled)
await close('סיום')
return o
