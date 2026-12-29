// עיצוב סוגריים מהרגע שפותחים אותם: בגוף, בביאור בתוך השורה ובביאור בדפי הכתיבה; ואחרי הסוגר חוזרים לכתב הקודם
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { runCommand } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const live = (mode, more = {}) =>
  (app.prefs.brackets = {
    kinds: ['round'],
    notes: true,
    per: { round: { pct: 100, font: 'Miriam', live: mode } },
    ...more
  })
const fresh = async printLayout => {
  const meta = newDocMeta('ב')
  meta.settings.printLayout = printLayout
  const P = S.nodes.paragraph.create({ id: 'p' }, S.text('טקסט בגוף'))
  F.addTab(F.makeTab(S.nodes.doc.create(null, [P]), meta))
  await wait(900)
  app.view.focus()
  app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, 10)))
}
const type = text => {
  for (const ch of text) {
    const v = app.activeView(),
      { from, to } = v.state.selection
    if (!v.someProp('handleTextInput', f => f(v, from, to, ch))) v.dispatch(v.state.tr.insertText(ch, from, to))
  }
}
// הטקסט בחיבור; מה שבגופן של הסוגריים מסומן בכוכביות
const read = () => {
  let out = ''
  app.view.state.doc.descendants(n => {
    if (n.type.name === 'note') out += '|'
    if (n.isText) out += n.marks.some(m => m.type.name === 'font') ? '*' + n.text + '*' : n.text
  })
  return out
}
for (const [name, pages] of [
  ['flow', false],
  ['pages', true]
]) {
  live('open')
  await fresh(pages)
  type(' (רא')
  const opened = read()
  type('ה) סוף ')
  const body = read()
  runCommand('note:main')
  await wait(700)
  const inner = app.activeView() !== app.view
  type('ביאור (שם')
  const noteOpen = read()
  type(') המשך')
  o[name] = { opened, body, inner, noteOpen, note: read() }
}
// הסוגר עצמו לא מעוצב כשבחרו "רק התוכן"; סוגריים ריקים; בלי ביאורים; ורק בסגירה
await fresh(false)
app.prefs.brackets.per.round.what = 'inside'
type(' (אב) ג () ד')
o.inside = read()
live('open', { notes: false })
await fresh(false)
runCommand('note:main')
await wait(700)
type('ב (שם) ג')
o.noNotes = read()
live(true)
await fresh(false)
type(' (א')
const before = read()
type('ב) ג')
o.onClose = [before, read()]
delete app.prefs.brackets
return o
