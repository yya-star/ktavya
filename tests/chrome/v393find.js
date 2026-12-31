// חיפוש והחלפה לא פוגעים בחיבור: זמן חסום לתבניות, ניקוד, קישורים והערות מגיה, סגנונות פסקה, הדבקה בתוך ביאור, כיוון והקטע המסומן
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { EditorState, TextSelection } = await import('prosemirror-state')
const { Slice, Fragment } = await import('prosemirror-model')
const { search } = await import('ky/src/ui/shell/findMatches.js')
const { replaceHit } = await import('ky/src/ui/shell/findreplace.js')
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms))
const N = schema.nodes,
  M = schema.marks
const T = (t, ...m) => schema.text(t, m)
const P = (...kids) => N.paragraph.create({ id: 'p' + Math.random() }, kids)
const doc = (...kids) => N.doc.create(null, kids)
const base = { full: true, nikud: true, notes: true, controls: false }
const find = (d, q, o = {}) => search(d, q, { ...base, ...o })
const words = (t, q, o) => find(doc(P(T(t))), q, o).map(h => h.match)
const change = (d, q, rv, o = {}, extra = {}) => {
  const tr = EditorState.create({ doc: d }).tr
  for (const h of find(d, q, o).reverse()) replaceHit(tr, h, rv, { wild: o.wild || o.regex, ...extra })
  tr.doc.check()
  return tr.doc
}
const blocks = d => {
  const out = []
  d.forEach(n => out.push(n.type.name + (n.attrs.style ? '/' + n.attrs.style : '') + ':' + n.textContent))
  return out
}
const r = {}
// ---- תבניות שהתאמה ריקה שלהן פוגשת סמל, ותבניות עם הרבה דרכי התאמה
r.emoji = ['*', '(*)', 'a{0,}'].map(q => words('ab😀cd', q, { wild: true }).length)
r.emojiText = words('ab😀cd', 'b?c', { wild: true })
const long = doc(P(T('שלום עולם וכן הלאה בלי מספר '.repeat(1500))), P(T('סוף: 1')))
r.fast = ['(*) (*)[0-9]{3}', '([א-ת ]{1,})@:[א-ת]', '*[0-9]{2}'].map(q => {
  const t = performance.now()
  const n = find(long, q, { wild: true }).length
  return [n, performance.now() - t < 4000]
})
// ---- מה שכתוב נמצא
r.power = [words('x^2 וגם 10^5', 'x^2'), words('x^2 וגם 10^5', '10^5')]
r.nikudCode = [words('שָׁלום', '^u1464').length, words('שָׁלום', '[^u1456-^u1474]', { wild: true }).length]
r.spaces = [
  words('שלום   עולם שלוםעולם', 'שלום עולם', { space: true }),
  words('אבגד אב', 'א ב', { space: true, word: true })
]
// ---- ניקוד בסוף קבוצה
r.pointed = change(doc(P(T('דף יבִּ'))), '([א-ת]+) ([א-ת]+)', '\\2 \\1', { regex: true }).textContent === 'יבִּ דף'
// ---- קישור והערת מגיה: באמצע נשארים, ועל חלק ממה שהוחלף לא
const marks = d => {
  const out = []
  d.descendants(n => void (n.isText && out.push(n.text + (n.marks.length ? '+' + n.marks.map(m => m.type.name) : ''))))
  return out
}
const link = M.link.create({ href: 'https://example.org' }),
  comment = M.comment.create({ id: 'c1' })
r.link = marks(change(doc(P(T('אחד שני שלישי', link))), 'שני', 'חדש'))
r.comment = marks(change(doc(P(T('לפני '), T('מילה', comment), T(' אחרי'))), 'מילה', 'חדש'))
r.partLink = marks(change(doc(P(T('אחד', link), T(' שני'))), 'חד ש', '-'))
// ---- סוג הפסקה וסגנונה
r.emptyLines = blocks(
  change(
    doc(
      N.heading.create({ id: 'h1', level: 1 }, T('אב')),
      P(),
      N.paragraph.create({ id: 'a', style: 'body' }, T('גד')),
      P(),
      N.paragraph.create({ id: 'b', style: 'quote' }, T('הו'))
    ),
    '^p^p',
    '^p'
  )
)
const broken = doc(
  P(T('א')),
  N.page_break.create({ id: 'k' }),
  N.paragraph.create({ id: 'c', style: 'quote' }, T('בגד'))
)
r.breakThenText = [blocks(change(broken, '^mב', 'ב')), blocks(change(broken, '^mב', '^mX'))]
// ---- כמה פסקאות מהלוח בתוך ביאור
const clip = new Slice(Fragment.from([P(T('ש1')), P(T('ש2'))]), 1, 1)
const noted = change(doc(P(T('א'), N.note.create({ id: 'n1', sys: 's1' }, T('בXג')), T('ד'))), 'X', '^c', {}, { clip })
r.clipInNote = [noted.childCount, noted.child(0).child(1).childCount, noted.textContent]
// ---- החלון: כיוון והקטע המסומן
const meta = newDocMeta('כיוון')
addTab(makeTab(doc(P(T('דג א')), P(T('דג ב')), P(T('דג ג')), P(T('דג ד'))), meta))
await wait(400)
const box = () => document.querySelector('.findbar')
const btn = label => [...box().querySelectorAll('button')].find(b => b.textContent === label)
const pick = async (title, value) => {
  const s = box().querySelector(`[title="${title}"]`)
  s.value = value
  s.dispatchEvent(new Event('change'))
  await wait(60)
}
const text = () => app.view.state.doc.textBetween(0, app.view.state.doc.content.size, '|')
const select = (a, b = a) =>
  app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, a, b)))
const start = i => {
  let pos = 1
  for (let k = 0; k < i; k++) pos += app.view.state.doc.child(k).nodeSize
  return pos
}
const count = () => box().querySelector('.fcount').textContent
runCommand('replace')
await wait()
const q = document.getElementById('ky-find-q'),
  into = document.getElementById('ky-find-r')
q.value = 'דג'
q.dispatchEvent(new Event('input'))
await wait()
const enter = async () => {
  q.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  await wait(60)
  return app.view.state.selection.from
}
select(start(3) + 4)
await pick('כיוון החיפוש', 'up')
r.up = [await enter(), await enter()].map(p => [0, 1, 2, 3].findIndex(i => start(i) === p))
into.value = 'X'
btn('החלף').click()
await wait(60)
btn('החלף').click()
await wait(60)
r.replacedUp = text()
btn('החלף').click()
btn('החלף').click()
await wait(60)
r.stopsAtStart = text()
for (let i = 0; i < 3; i++) runCommand('undo')
await wait()
r.undone = text()
select(start(3) + 4)
await pick('כיוון החיפוש', 'down')
btn('החלף').click()
await wait(60)
r.nothingAfter = [text(), count()]
await pick('כיוון החיפוש', 'all')
select(start(0), start(0) + 4)
await pick('היקף החיפוש', 'sel')
r.firstPart = count()
select(start(2), start(3) + 4)
btn('החלף הכול').click()
await wait()
r.secondPart = text()
box().querySelector('.fclose').click()
runCommand('replace')
await wait()
r.scopeAfterClose = box().querySelector('[title="היקף החיפוש"]').value
box().querySelector('.fclose').click()
return r
