// תבניות דף שער, החלפת צורת שער קיים, ועריכה אחידה של הביאורים
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { editMode } = await import('ky/src/editor/notes.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { TextSelection } = await import('prosemirror-state')
const { newId } = await import('ky/src/util.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const v = app.view,
  out = {}
const P = t => schema.nodes.paragraph.create({ id: newId() }, schema.text(t))
v.dispatch(
  v.state.tr.replaceWith(0, v.state.doc.content.size, [P('פתיחה'), P('המחבר כותב במחברת קטע לדוגמה '.repeat(20))])
)
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 2)))
for (const k of ['plain', 'frame', 'gate', 'full']) {
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, v.state.doc.content.size - 2)))
  runCommand('title_page_' + k)
  await wait(50)
}
const shown = () => v.state.doc.children.filter(n => n.type.name === 'title_page').map(n => n.attrs.look)
out.one = shown() // שער אחד לחיבור: כל צורה מחליפה את הקודמת
// חיבור מגרסה קודמת, שיש בו כמה שערים
const T = look => schema.nodes.title_page.create({ id: newId(), look }, [P('שער'), P('ישן')])
v.dispatch(v.state.tr.insert(0, ['plain', 'frame', 'gate'].map(T)))
out.inserted = shown()
// החלפת צורה: הסמן בתוך השער הראשון
let first = null
v.state.doc.forEach((n, p) => {
  if (n.type.name === 'title_page' && first == null) first = p
})
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, first + 3)))
runCommand('title_page_gate')
await wait(50)
out.changed = v.state.doc.nodeAt(first).attrs.look
out.editorClass = v.dom.querySelector('section.titlepage').className
// עימוד: כל שער בעמוד משלו עם הצורה שלו
let m = document.getElementById('T-m')
if (!m) {
  m = document.createElement('div')
  m.id = 'T-m'
  m.style.cssText = 'position:absolute;left:-30000px;top:0'
  document.body.append(m)
}
let o = document.getElementById('T-out')
if (!o) {
  o = document.createElement('div')
  o.id = 'T-out'
  o.style.cssText = 'position:absolute;left:0;top:0;z-index:99999;background:#888'
  document.body.append(o)
}
const r = await layoutDocument(v.state.doc, app.meta, m, o)
out.pages = r.pages.length
out.pageLooks = r.pages.map(p => p.querySelector('section.titlepage')?.className || '-')
// שמירה ופתיחה: הצורה נשמרת ב־HTML של החיבור
const dom = schema.nodes.title_page.spec.toDOM(v.state.doc.nodeAt(first))
out.toDOM = JSON.stringify(dom[1])
// עריכה אחידה
out.defaults = app.meta.systems.map(s => s.id + ':' + editMode(s)).join(' ')
runCommand('note_edit_inline')
await wait(20)
out.afterInline = app.meta.systems.map(s => s.id + ':' + editMode(s)).join(' ')
out.active = commands.get('note_edit_inline').active()
runCommand('note_edit_line')
return out
