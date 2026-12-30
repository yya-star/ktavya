// חלונית המבנה: קיפול, הצגה עד רמה, גרירת פרק, תפריט בלחיצה ימנית, Alt+Shift+חץ בכותרת ועל ציון, ותמונות העמודים
const { app } = await import('ky/src/ctx.js')
const { runCommand, handleKey } = await import('ky/src/commands.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const o = {}
const H = (level, text) => N.heading.create({ id: newId(), level }, schema.text(text))
const P = (...parts) =>
  N.paragraph.create(
    { id: newId() },
    parts.map(p => (typeof p === 'string' ? schema.text(p) : p))
  )
const note = text => N.note.create({ id: newId('n'), sys: 's1' }, schema.text(text))
await app.file.newDoc('plain')
await wait(500)
const v = app.view
const setup = () =>
  v.dispatch(
    v.state.tr.replaceWith(0, v.state.doc.content.size, [
      P('הקדמה'),
      H(1, 'א'),
      P('תוכן א', note('ביאור א')),
      H(2, 'א1'),
      P('תוכן א1'),
      H(3, 'א1א'),
      P('תוכן א1א'),
      H(2, 'א2'),
      P('תוכן א2'),
      H(1, 'ב'),
      P('תוכן ב')
    ])
  )
setup()
app.ui.sidePane('struct')
await wait(600)
const items = () => [...document.querySelectorAll('.ol-item')]
const rows = () => items().map(i => i.className.match(/l\d/)[0] + ' ' + i.textContent)
const row = text => items().find(i => i.textContent.split(' ').at(-1) === text)
const doc = () => {
  const out = []
  v.state.doc.forEach(n => out.push((n.type.name === 'heading' ? n.attrs.level + ':' : '') + n.textContent))
  return out.join(' | ')
}
const pick = async (from, name) => {
  from()
  await wait(80)
  ;[...document.querySelectorAll('.menu .mi')].find(m => m.textContent === name).click()
  await wait(550)
}
const context = (text, name) =>
  pick(
    () =>
      row(text).dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 900, clientY: 300 })
      ),
    name
  )
const levels = name => pick(() => document.querySelector('.ol-levels').click(), name)
const undo = async () => {
  runCommand('undo')
  await wait(550)
}
const before = doc()

// ---------- קיפול ורמות ----------
o.rows = rows()
document.querySelectorAll('.ol-fold')[0].click()
o.folded = rows()
await levels('הרחבת הכול')
await levels('הצגה עד רמה 2')
o.level2 = rows()
await levels('קיפול הכול')
o.level1 = rows()
await levels('הרחבת הכול')

// ---------- התפריט ----------
await context('א1', 'הורדת רמה')
o.demoted = rows()
await undo()
await context('ב', 'העברה למעלה')
o.up = doc()
await undo()
await context('א1', 'העברה למטה')
o.down = doc()
o.notes = v.state.doc.textContent.includes('ביאור א')
await undo()
await context('א1', 'כותרת חדשה אחרי')
await wait(300) // ההקלדה – צעד ביטול נפרד
v.dispatch(v.state.tr.insertText('חדשה'))
o.added = doc()
await undo()
await undo()
await context('א1', 'בחירת הכותרת והתוכן')
const { from, to } = v.state.selection
o.selected = v.state.doc.textBetween(from, to, ' ')
await context('א1', 'מחיקת הכותרת והתוכן')
o.deleted = doc()
await undo()
o.restored = doc() === before

// ---------- גרירה ----------
const drag = async (text, target, after) => {
  const data = new DataTransfer(),
    r = row(target).getBoundingClientRect(),
    at = {
      bubbles: true,
      cancelable: true,
      dataTransfer: data,
      clientX: r.left + 5,
      clientY: after ? r.bottom - 1 : r.top + 1
    }
  row(text).dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: data }))
  row(target).dispatchEvent(new DragEvent('dragover', at))
  const line = !document.querySelector('.ol-drop').hidden
  row(target).dispatchEvent(new DragEvent('drop', at))
  await wait(550)
  return line
}
o.dragLine = await drag('ב', 'א')
o.dragged = doc()
await undo()
o.dragInside = await drag('א', 'א2') // לתוך עצמו – לא זז
o.inside = doc() === before

// ---------- מקשים ----------
const put = (text, at = 1) => {
  let pos = 0
  v.state.doc.descendants((n, p) => {
    if (n.isTextblock && n.textContent.startsWith(text)) pos ||= p + at
  })
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos)))
}
const key = k => handleKey(v, new KeyboardEvent('keydown', { key: k, code: k, altKey: true, shiftKey: true }))
put('א1')
key('ArrowRight')
o.keyUp = doc().split(' | ')[3]
key('ArrowLeft')
o.keyDown = doc().split(' | ')[3]
o.childrenStay = doc().split(' | ')[5]
// הסמן על ציון: אותם מקשים מזיזים את הציון, גם כשהוא בכותרת
v.dispatch(
  v.state.tr.replaceWith(
    0,
    v.state.doc.content.size,
    N.heading.create({ id: newId(), level: 2 }, [schema.text('אחת שתיים'), note('ציון'), schema.text(' שלוש ארבע')])
  )
)
let mark = 0
v.state.doc.descendants((n, p) => {
  if (n.type.name === 'note') mark = p
})
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, mark)))
key('ArrowLeft')
o.marker = [v.state.doc.child(0).attrs.level, v.state.doc.child(0).child(0).text]

// ---------- שמירה ----------
setup()
await wait(500)
await context('א2', 'העלאת רמה')
const saved = parseFile(JSON.stringify(serializeTab(app.tab)))
o.saved = saved.doc.eq(v.state.doc)

// ---------- תמונות העמודים ----------
v.dispatch(
  v.state.tr.insert(
    v.state.doc.content.size,
    Array.from({ length: 30 }, () => P('שורה של טקסט לבדיקה. '.repeat(25)))
  )
)
await wait(1200)
app.ui.sidePane('thumbs')
await wait(2500)
const shells = [...document.querySelectorAll('.ol-pages-list .pl-shell')]
o.thumbs = [
  shells.length === app.pageWrite.pages.length,
  shells.length > 2,
  shells[0].offsetWidth < 260 && shells[0].offsetWidth > 60
]
shells[2].click()
await wait(500)
o.jump = [app.pageWrite.currentPage(), shells.findIndex(s => s.classList.contains('cur'))]
app.ui.toggleOutline()
return o
