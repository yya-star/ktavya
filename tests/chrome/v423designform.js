// "עיצוב החיבור" (ui/dialogs/designform.js), הלשוניות "דף", "טקסט", "כותרות", "הערות" ו"תוכן ומפתח": פתיחה וסגירה לא משנות דבר באף תבנית, שינוי אחד נוגע רק בשדה
// שלו, וביטול ו"שחזור המצב בפתיחה" מחזירים
const { app } = await import('ky/src/ctx.js'),
  { runCommand } = await import('ky/src/commands.js'),
  { templateList } = await import('ky/src/doc/model.js'),
  w = ms => new Promise(r => setTimeout(r, ms)),
  o = { opened: {}, notes: {}, changed: {}, undone: [], restored: null }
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
const labels = () => [...box().querySelectorAll('#fields label')].map(l => l.firstChild.textContent)
const flat = (x, at = '', out = {}) => {
  if (x && typeof x === 'object') for (const k in x) flat(x[k], at ? at + '.' + k : k, out)
  else out[at] = x
  return out
}
const now = () => flat(JSON.parse(JSON.stringify(app.meta)))
const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k]).sort()
const change = (name, value) => {
  const c = control(name)
  if (!c) throw new Error('אין שדה: ' + name + ' | ' + labels().join(', '))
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
  fields.push(labels().join(', '))
  tab('heads')
  fields.push(box().querySelectorAll('#fields label').length)
  tab('notes')
  // כל השורות, כולל אלה שמוסתרות בתבנית
  const names = [...box().querySelectorAll('.pick button')].map(b => b.textContent)
  const notes = {}
  for (const [i, name] of names.entries()) {
    box().querySelectorAll('.pick button')[i].click()
    notes[name] = labels().length
  }
  o.notes[t] = notes
  await close('סיום')
  o.opened[t] = [fields, diff(was, now())]
}

app.ui.setTemplate('regular')
await w(150)
const first = now(),
  whole = JSON.stringify(app.meta),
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

// ההערות: כל שינוי בשורה אחת, בשדה אחד. בכל תבנית בפני עצמה, כי המדורים שלה אחרים
const system = name => [...box().querySelectorAll('.pick button')].find(b => b.textContent.startsWith(name)).click()
o.sections = {}
for (const [t, name, field, value] of [
  ['regular', 'הערות א׳', 'מוצגת בעימוד', false],
  ['regular', 'הערות א׳', 'מקום', 'end'],
  ['regular', 'הערות א׳', 'ציון', 'num'],
  ['regular', 'הערות ב׳', 'גופן', 'David'],
  ['regular', 'הערות ב׳', 'גודל', '12'],
  ['regular', 'הערות ב׳', 'טורים', '3'],
  ['regular', 'הערות א׳', 'הערות זו אחר זו באותה שורה', null],
  ['regular', 'הערות ב׳', 'תחילת ההערה', '2'],
  ['regular', 'הערות ב׳', 'מספור', 'h2'],
  ['regular', 'הערות ב׳', 'ציון בצבע המערכת', null],
  ['regular', 'הערות ב׳', 'ריווח שורות', '1.6'],
  ['regular', 'הערות ב׳', 'ריווח שורות', ''],
  ['regular', 'הערות ב׳', 'יישור', 'right'],
  ['regular', 'הערות ב׳', 'שורה אחרונה במרכז', null],
  ['regular', 'כותרת צד', 'צד', 'left'],
  ['regular', 'כותרת צד', 'מראה', 'box'],
  ['regular', 'כותרת צד', 'מודגש', null],
  ['regular', 'כותרת צד', 'באיזה שול', 'outer'],
  ['regular', 'הערות א׳', 'קו בין הטקסט להערות', 'double'],
  ['regular', 'הערות א׳', 'קו בעימוד הספר', 'stars'],
  ['gemara', 'פירוש פנימי', 'מקום', 'outer'],
  ['gemara', 'פירוש פנימי', 'רוחב הפירושים, באחוזים מהטקסט', '30'],
  ['gemara', 'פירוש פנימי', 'רוחב הפירושים, באחוזים מהטקסט', ''],
  ['gemara', 'פירוש פנימי', 'שומר דף לטקסט', null],
  ['mb', 'שער הציון', 'שם המערכת מעל ההערות', null]
]) {
  app.ui.setTemplate(t)
  await w(60)
  await open()
  tab('notes')
  system(name)
  const was = now()
  if (control(field)) change(field, value)
  await w(40)
  o.sections[[t, name, field, value].join(' ')] = diff(was, now())
  await close('שחזור המצב בפתיחה')
  if (diff(was, now()).length) o.undone.push([t, field, diff(was, now())])
}

// "מי עומד איפה": החלפה בין שני הפירושים שבצדדים, וסדר בתחתית
app.ui.setTemplate('gemara')
await w(60)
await open()
tab('notes')
const at = () => app.meta.layout.sections.map(s => s.id + ':' + s.position).join(' ')
const side = box().querySelector('.place-row[data-area=side] select')
o.arranged = [at()]
side.value = [...side.options].find(x => x.textContent === 'פירוש חיצוני').value
side.dispatchEvent(new Event('change'))
o.arranged.push(at())
box().querySelector('.place-row[data-area=bottom] .place-tool[aria-label="למטה"]').click()
o.arranged.push(at(), app.meta.layout.groups)
await close('שחזור המצב בפתיחה')

// תוכן העניינים והמפתח הם בלוקים במסמך: כל שינוי הוא צעד אחד בביטול, ו"שחזור המצב בפתיחה" מחזיר גם אותם
const blocks = () => app.view.state.doc.content.content.map(n => n.type.name).join(' '),
  { schema } = await import('ky/src/doc/schema.js'),
  { nodes } = schema,
  text = s => nodes.paragraph.create({ id: 'p' + s }, schema.text('ענן קשת ' + s))
app.view.dispatch(
  app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, [
    nodes.title_page.create(null, text('א')),
    nodes.page_break.create({ id: 'pb' }),
    text('ב'),
    text('ג')
  ])
)
await open()
tab('refs')
const source = app.view.state.doc
o.refs = { labels: labels(), steps: [[box().querySelector('#fields .hint').textContent, blocks()]] }
for (const [name, value] of [
  ['תוכן עניינים', 'start'],
  ['עד רמה', '3'],
  ['תוכן עניינים', 'end'],
  ['תוכן עניינים', '']
]) {
  change(name, value)
  o.refs.steps.push([name + ' ' + value, blocks(), control('תוכן עניינים').value, control('עד רמה')?.value])
}
await close('שחזור המצב בפתיחה')
o.refs.back = app.view.state.doc.eq(source)
await open()
tab('refs')
change('תוכן עניינים', 'start')
await close('סיום')
undo()
o.refs.undone = app.view.state.doc.eq(source)
// הוכנס ביד באמצע, ויש ערכים למפתח
app.view.dispatch(
  app.view.state.tr
    .insert(source.content.size - source.lastChild.nodeSize, nodes.toc.create({ id: 't', depth: 1, leader: 'dash' }))
    .insert(source.content.size, nodes.paragraph.create({ id: 'e' }, nodes.index_entry.create({ term: 'קשת' })))
)
await open()
tab('refs')
o.refs.here = [control('תוכן עניינים').value, labels()]
change('מפתח עניינים בסוף', true)
change('תוכן עניינים', 'start')
o.refs.moved = [blocks(), app.view.state.doc.child(2).attrs.leader]
change('מפתח עניינים בסוף', false)
o.refs.moved.push(blocks())
await close('סיום')
app.meta.settings.track = true
await open()
tab('refs')
o.refs.tracked = control('תוכן עניינים').disabled
await close('סיום')
app.meta.settings.track = false

// בפריסת הדפסה: סוגי ההערות, ורק מה שפועל בדפי הכתיבה
app.ui.setTemplate('regular')
Object.assign(app.meta.settings, { printLayout: true, plPaginate: undefined })
await w(150)
await open()
tab('notes')
system('הערות ב׳')
const print = now()
o.print = { labels: labels() }
for (const [name, value] of [
  ['טורים', '3'],
  ['קו לפני המערכת הזו', 'dots']
]) {
  change(name, value)
  o.print[name] = diff(print, now())
}
await close('שחזור המצב בפתיחה')
o.print.back = diff(print, now())
Object.assign(app.meta, JSON.parse(whole))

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
