// חלון החיפוש המלא: תווים כלליים, היקף, כיוון, טבלת העיצוב, הודעה על תבנית שגויה, ביטול אחד, והמתג שמחזיר את החיפוש הקודם
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const T = (t, ...m) => schema.text(t, m)
const P = (...kids) => N.paragraph.create({ id: 'p' + Math.random() }, kids)
const meta = newDocMeta('חיפוש מלא')
addTab(
  makeTab(
    N.doc.create(null, [
      P(T('דף 12 דף 13')),
      P(T('דף 14'), N.note.create({ id: 'n1', sys: meta.systems[0].id }, T('דף 15'))),
      P(T('דף 16'))
    ]),
    meta
  )
)
await wait(400)
const box = () => document.querySelector('.findbar')
const field = id => document.getElementById('ky-find-' + id)
const count = () => box().querySelector('.fcount').textContent
const btn = label => [...box().querySelectorAll('button')].find(b => b.textContent.startsWith(label))
const check = label =>
  [...box().querySelectorAll('label')].find(l => l.textContent.trim() === label).querySelector('input')
const pick = async (title, value) => {
  const s = box().querySelector(`[title="${title}"]`)
  s.value = value
  s.dispatchEvent(new Event('change'))
  await wait(100)
}
const type = async (id, v) => {
  field(id).value = v
  field(id).dispatchEvent(new Event('input'))
  await wait()
}
const text = () => app.view.state.doc.textBetween(0, app.view.state.doc.content.size, '|')
const before = () => app.view.state.doc.textContent
const r = {}
runCommand('replace')
await wait()
check('תווים כלליים').click()
r.disabled = ['מילה שלמה', 'כל צורות המילה', 'התעלם מניקוד'].map(l => check(l).disabled)
await type('q', '(דף) ([0-9]@)>')
r.wild = count()
r.leftToRight = field('q').dir
await type('q', '[א')
r.problem = [count(), field('q').getAttribute('aria-invalid')]
await type('q', '(דף) ([0-9]@)>')
await pick('היקף החיפוש', 'notes')
r.onlyNotes = count()
const first = app.view.state.doc.child(0)
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, 1, 1 + first.content.size)))
await pick('היקף החיפוש', 'sel')
r.selection = count()
field('r').value = '\\2 \\1'
btn('החלף הכול').click()
await wait()
r.replacedSelection = text()
r.stillInSelection = count()
runCommand('undo')
await wait()
r.undone = text()
await pick('היקף החיפוש', 'doc')
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, first.nodeSize + 1)))
await pick('כיוון החיפוש', 'down')
btn('החלף הכול').click()
await wait()
r.fromCursor = text()
runCommand('undo')
await wait()
await pick('כיוון החיפוש', 'all')
// טבלת העיצוב
btn('עיצוב').click()
await wait(100)
box().querySelector('.flooks').open = true
await type('q', '1[0-9]')
field('r').value = ''
await pick('סימון במרקר להחלפה', '#c8f0c8')
await pick('יישור להחלפה', 'center')
btn('החלף הכול').click()
await wait()
await type('q', '')
await pick('סימון במרקר לחיפוש', '#c8f0c8')
r.highlighted = count()
r.aligned = app.view.state.doc.child(2).attrs.align
btn('בלי עיצוב').click()
await wait(100)
r.cleared = btn('עיצוב').textContent
r.tableStaysOpen = box().querySelector('.flooks').open
// תוצאה בגוף שבתוכה ביאור שגם בו יש תוצאה: שתיהן מוחלפות
check('תווים כלליים').checked || check('תווים כלליים').click()
await type('q', 'ד*[56]>')
field('r').value = '«^&»'
r.nested = count()
btn('החלף הכול').click()
await wait()
r.nestedDone = text()
runCommand('undo')
await wait()
check('תווים כלליים').click()
// "כל צורות המילה" ו"נשמע דומה" לא מחליפות טקסט (אותיות השימוש היו נמחקות); עיצוב בלבד – כן
r.loose = []
for (const label of ['כל צורות המילה', 'נשמע דומה']) {
  check(label).click()
  await type('q', 'דף')
  field('r').value = 'עמוד'
  const was = text()
  btn('החלף').click()
  btn('החלף הכול').click()
  await wait()
  r.loose.push([count(), text() === was])
  field('r').value = ''
  await pick('יישור להחלפה', 'left')
  btn('החלף הכול').click()
  await wait()
  r.loose.push([text() === was, app.view.state.doc.child(2).attrs.align])
  btn('בלי עיצוב').click()
  runCommand('undo')
  await wait()
  check(label).click()
}
// סימן מהרשימה מפעיל את התבנית
check('תווים כלליים').click()
const specials = box().querySelector('select[aria-label="סימנים מיוחדים"]')
specials.value = '*'
specials.dispatchEvent(new Event('change'))
r.fromList = [field('q').value, check('תווים כלליים').checked]
// המתג כבוי: החלון הקודם. פעיל שוב: המלא
box().querySelector('.fclose')?.click()
const saved = app.prefs.wordFind
r.preference = saved
app.prefs.wordFind = false
runCommand('replace')
await wait()
const labels = () =>
  [...box().querySelectorAll('.fopts label')].map(l => l.textContent.trim()).filter(t => t.length < 30)
r.off = [labels(), document.querySelectorAll('.findbar').length]
await type('q', '^#^#')
r.offCount = count()
// הבחירה נשמרת גם בטעינה הבאה, וערך לא תקין חוזר לברירת המחדל
app.savePrefs()
const { loadPrefs, checkPrefs } = await import('ky/src/io/storage.js')
r.persists = loadPrefs().wordFind
app.prefs.wordFind = saved
app.savePrefs()
r.persistsOn = loadPrefs().wordFind
r.badValue = checkPrefs({ wordFind: 'x' }).wordFind ?? 'ברירת המחדל'
runCommand('replace')
await wait()
r.on = labels().includes('תווים כלליים')
box().querySelector('.fclose')?.click()
return r
