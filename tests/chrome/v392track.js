// מעקב אחר שינויים בעורך: הפעלה, הקלדה (גם בהרכבה), מחיקה, חלוקה וצירוף, הדבקה, גרירה, החלפת הכול, ביאורים, תיקון
// אוטומטי ורישיות, בלוקים וטבלה, מעבר בין שינויים, קבלה ודחייה, ביטול, שמירה, ומה קורה ליד שינויים כשהמעקב כבוי.
// סימון בתוצאות: ‎+[נוסף]‎ ‎-[נמחק]‎, ¶+ ו־¶- לסוף פסקה
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { runCommand } = await import('ky/src/commands.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const { resolvedDoc } = await import('ky/src/editor/track/resolve.js')
const { changesIn } = await import('ky/src/editor/track/list.js')
const { services } = await import('ky/src/ctx/services.js')
const { TextSelection, NodeSelection } = await import('prosemirror-state')
const w = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await w(400)
app.prefs.authorName = 'ראובן'
const v = app.view,
  out = {},
  n = S.nodes
const P = (...c) =>
  n.paragraph.create(
    null,
    c.filter(Boolean).map(x => (typeof x === 'string' ? S.text(x) : x))
  )
const note = s => n.note.create({ id: 'nt1', sys: app.meta.systems[0].id }, S.text(s))
const cell = s => n.table_cell.create(null, P(s))
const table = (...rows) =>
  n.table.create(
    null,
    rows.map(r => n.table_row.create(null, r.map(cell)))
  )
const sign = tc => (tc ? '¶' + (tc.ins ? '+' : '') + (tc.del ? '-' : '') : '')
const show = node => {
  if (node.isText || node.isInline) {
    const text = node.isText ? node.text : node.type.name + '(' + node.children.map(show).join('') + ')'
    const has = k => node.marks.some(m => m.type.name === k)
    return (has('ins') ? '+' : '') + (has('del') ? '-' : '') + (has('ins') || has('del') ? '[' + text + ']' : text)
  }
  const inner = node.children.map(show).join('')
  if (node.isTextblock) return inner + sign(node.attrs.tc) + ' | '
  return '<' + node.type.name + sign(node.attrs.tc) + '>' + (inner ? inner + '</> ' : ' ')
}
const text = () => v.state.doc.children.map(show).join('').trim()
const plain = doc => doc.children.map(show).join('').trim()
let origin = ''
const setDoc = (...blocks) => {
  const doc = blocks.map(b => (typeof b === 'string' ? P(b) : b))
  v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, doc).setMeta('trackSettled', true))
  v.dispatch(v.state.tr.setMeta('closeHistory$', true))
  origin = plain(v.state.doc)
}
const at = (a, b = a) => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, a, b)))
const press = (key, view = v, opts = {}) =>
  view.dom.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true, ...opts }))
const type = (s, view = v) => {
  for (const ch of s) {
    const { from, to } = view.state.selection
    if (!view.someProp('handleTextInput', f => f(view, from, to, ch))) view.dispatch(view.state.tr.insertText(ch))
  }
}
// הדפדפן מוחק תו בעצמו; כאן אותה עסקה
const back = () => {
  const { empty, from } = v.state.selection
  if (!press('Backspace')) return
  if (empty && v.state.selection.from === from) v.dispatch(v.state.tr.delete(from - 1, from))
}
// מצב המסמך; אם דחיית הכול לא מחזירה את המקור – זה כתוב
const now = () => {
  const back = plain(resolvedDoc(v.state.doc, false))
  return text() + (back === origin ? '' : ' !!' + back)
}

// ----- הפעלה -----
const status = () => {
  const b = document.querySelector('.st-track')
  return [b.hidden, b.textContent]
}
out.off = [app.meta.settings.track ?? null, status()]
runCommand('track_changes')
out.on = [app.meta.settings.track, status()]

// ----- הקלדה ומחיקה -----
const type1 = {}
setDoc('אחת שתיים שלוש')
at(5)
type('חדש ')
type1.insert = now()
back()
back()
type1.ownIsDeleted = now()
setDoc('אחת שתיים שלוש')
at(5, 10)
type('אב')
type1.over = now()
at(4)
back()
back()
type1.back = [now(), v.state.selection.from]
v.dispatch(v.state.tr.delete(2, 3))
type1.again = [now(), v.state.selection.from]
runCommand('undo')
type1.undo = now()
runCommand('undo')
type1.undoAll = now()
runCommand('redo')
type1.redo = now()
out.typing = type1

// ----- הרכבה (מקלדת של טלפון): נרשמת כולה בסופה, גם כשהיא מחליפה בחירה או מילה, וביטול אחד מחזיר הכול -----
const compose = async (...edits) => {
  v.dom.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
  for (const [from, to, s] of edits) {
    v.dispatch(v.state.tr.insertText(s, from, to))
    at(from + s.length)
  }
  const during = v.state.doc.rangeHasMark(0, v.state.doc.content.size, S.marks.ins)
  v.dom.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }))
  await w(120)
  return [during, now(), v.state.selection.from]
}
const phone = {}
setDoc('אחת שתיים שלוש')
at(5, 10)
phone.over = await compose([5, 10, 'א'], [5, 6, 'אב'])
runCommand('undo')
phone.undo = text() === origin
at(10)
phone.word = await compose([5, 10, 'שלושים'])
setDoc('אחת שתיים שלוש')
at(5)
phone.insert = await compose([5, 5, 'ש'], [5, 6, 'שש '])
out.phone = phone

// ----- פסקאות -----
const paras = {}
setDoc('אחת שתיים', 'שלוש', 'ארבע')
at(5)
press('Enter')
paras.enter = now()
type('א')
paras.typed = now()
back()
back()
paras.rejoin = now()
setDoc('אחת', 'שתיים', 'שלוש')
at(6)
back()
paras.join = [now(), v.state.selection.from]
at(3, 14)
press('Delete')
paras.across = [now(), v.state.selection.from]
paras.final = plain(resolvedDoc(v.state.doc))
paras.list = changesIn(v.state.doc).map(c => c.kind + ' ' + c.author + ' ' + c.text)
runCommand('change_accept_all')
paras.accepted = text()
runCommand('undo')
runCommand('change_reject_all')
paras.rejected = text() === origin
out.paragraphs = paras

// ----- לוח, גרירה, החלפה, תיקון אוטומטי, רישיות -----
const edits = {}
const paste = (html, plainText) => {
  const data = new DataTransfer()
  if (html) data.setData('text/html', html)
  data.setData('text/plain', plainText)
  v.dom.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
}
setDoc('אחת שתיים', 'סוף')
at(5)
paste('<p>מודבק</p><p>פסקה</p>', 'מודבק')
edits.paste = now()
setDoc('אחת שתיים', 'סוף')
at(1, 5)
const clip = new DataTransfer()
v.dom.dispatchEvent(new ClipboardEvent('cut', { clipboardData: clip, bubbles: true, cancelable: true }))
edits.cut = [now(), clip.getData('text/plain')]
at(v.state.doc.content.size - 1)
paste(clip.getData('text/html'), clip.getData('text/plain'))
edits.cutPaste = now()
// ההעתקה היא של הנוסח הסופי
at(1, 10)
const copied = new DataTransfer()
v.dom.dispatchEvent(new ClipboardEvent('copy', { clipboardData: copied, bubbles: true, cancelable: true }))
edits.copy = [copied.getData('text/plain'), /tc-|data-tc/.test(copied.getData('text/html'))]
setDoc('אחת שתיים', 'סוף')
at(1, 5)
v.dragging = { slice: v.state.selection.content(), move: true }
const spot = v.coordsAtPos(v.state.doc.content.size - 1)
v.dom.dispatchEvent(
  new DragEvent('drop', {
    dataTransfer: new DataTransfer(),
    clientX: spot.left,
    clientY: (spot.top + spot.bottom) / 2,
    bubbles: true,
    cancelable: true
  })
)
v.dragging = null
edits.drag = now()
setDoc('בית גדול ובית קטן', 'עוד בית אחד')
services.ui.find(true)
await w(300)
const inputs = [
  ...document.querySelectorAll('.ol-find input[type=text], .ol-find input:not([type]), .ol-find input[type=search]')
]
inputs[0].value = 'בית'
inputs[0].dispatchEvent(new Event('input', { bubbles: true }))
inputs[1].value = 'בתים'
inputs[1].dispatchEvent(new Event('input', { bubbles: true }))
await w(300)
;[...document.querySelectorAll('.ol-find button')].find(b => b.textContent === 'החלף הכול').click()
await w(300)
edits.replaceAll = now()
// טקסט שנמחק לא נמצא שוב
inputs[0].dispatchEvent(new Event('input', { bubbles: true }))
await w(300)
;[...document.querySelectorAll('.ol-find button')].find(b => b.textContent === 'החלף הכול').click()
await w(200)
edits.replaceAgain = now() === edits.replaceAll
setDoc('')
at(1)
type('אמר שלומ לכולם')
edits.correct = now()
setDoc('hello world')
at(1, 6)
runCommand('case_upper')
edits.upper = now()
setDoc('אחת', 'שתיים')
at(1)
runCommand('move_down')
edits.move = now()
runCommand('mark_bold')
at(1, 4)
runCommand('clear_format')
edits.clearKeeps = now()
out.edits = edits

// ----- ביאורים -----
const notes = {}
setDoc(P('לפני', note('ביאור ראשון'), ' אחרי'))
const { openNoteById, deleteNote, closeNote } = await import('ky/src/editor/notes.js')
openNoteById('nt1')
await w(300)
const iv = app.activeInner.innerView
iv.dispatch(iv.state.tr.setSelection(TextSelection.create(iv.state.doc, 0, 5)))
type('הערה', iv)
notes.replace = [now(), iv.state.doc.textContent, iv.state.selection.from]
runCommand('undo')
runCommand('undo')
notes.undo = [now(), iv.state.doc.textContent]
closeNote(app.activeInner)
v.focus()
deleteNote(v, 'nt1')
notes.deleted = [now(), app.orphans?.length ?? 0]
at(2)
runCommand('note:' + app.meta.systems[0].id)
await w(300)
notes.added = now()
type('חדש', app.activeView())
notes.typed = now()
const own = changesIn(v.state.doc).map(c => c.kind + ' ' + c.text)
notes.list = own
out.notes = notes
if (app.activeInner) closeNote(app.activeInner)

// ----- בלוקים וטבלה -----
const blocks = {}
setDoc('אחת', n.divider.create({ kind: 'line' }), 'שתיים', table(['א', 'ב'], ['ג', 'ד']), 'סוף')
let place = 0
v.state.doc.forEach((x, pos) => (place = x.type.name === 'divider' ? pos : place))
v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, place)).deleteSelection())
blocks.divider = now()
const inCell = letter => {
  let p = 0
  v.state.doc.descendants((x, pos) => void (x.isText && x.text === letter && (p = pos)))
  at(p)
}
inCell('ג')
runCommand('table_delrow')
blocks.row = now()
runCommand('table_row')
blocks.newRow = now()
const toast = services.toast
let said = ''
services.toast = m => (said = m)
inCell('א')
runCommand('table_col')
await w(20)
blocks.column = [now(), said]
services.toast = toast
runCommand('change_accept_all')
blocks.accepted = text()
out.blocks = blocks

// ----- מעבר, קבלה ודחייה -----
const review = {}
setDoc('אחת שתיים שלוש', 'ארבע חמש')
at(5, 11)
press('Delete')
at(15)
type('!')
at(v.state.doc.content.size - 1)
type(' שש')
review.start = now()
at(1)
const sel = () => v.state.doc.textBetween(v.state.selection.from, v.state.selection.to)
runCommand('change_next')
review.next = [sel()]
runCommand('change_next')
review.next.push(sel())
runCommand('change_next')
review.next.push(sel())
runCommand('change_next')
review.next.push(sel())
runCommand('change_prev')
review.next.push(sel())
runCommand('change_next')
runCommand('change_accept')
review.accept = [text(), sel()]
runCommand('change_reject')
review.reject = [text(), sel()]
runCommand('undo')
review.undo = text()
at(1, v.state.doc.content.size - 1)
runCommand('change_reject')
review.selection = text()
out.review = review

// ----- מחבר אחר, ושמירה -----
const file = {}
setDoc('אחת שתיים')
at(10)
type(' חדש')
app.prefs.authorName = 'שמעון'
at(12, 14)
press('Delete')
at(1)
press('Enter')
file.two = now()
const saved = JSON.parse(JSON.stringify(serializeTab(app.tab, v.state)))
const opened = parseFile(JSON.stringify(saved))
file.saved = [plain(opened.doc) === text(), opened.meta.settings.track, !!opened.copyOnly]
file.authors = [...new Set(changesIn(opened.doc).map(c => c.author))]
runCommand('change_accept_all')
file.clean = /"(ins|del|tc)"/.test(JSON.stringify(serializeTab(app.tab, v.state).doc))
out.file = file

// ----- המעקב כבוי, ויש במסמך שינויים -----
const quiet = {}
setDoc('אחת שתיים')
at(5)
type('אאא')
at(9, 11)
press('Delete')
runCommand('track_changes')
quiet.off = [app.meta.settings.track ?? null, status()]
at(6)
type('ב')
at(10)
type('ג')
at(v.state.doc.content.size - 1)
press('Enter')
quiet.typed = text()
out.quiet = quiet
out.errors = services.errors.length
return out
