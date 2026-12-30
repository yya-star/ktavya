// החלונות של הפסקה כמו שמשתמשים בהם: כניסות בס״מ לכל הפסקאות שבבחירה, מעברי שורה ועמוד, ברירת מחדל, גבולות והצללה
// בלחיצה על הצדדים, צבעים נוספים; סימני העיצוב (¶) בלי להזיז דבר; וביאור, תא ותמונה מסומנת – בלי נפילה
const { app } = await import('ky/src/ctx.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection, NodeSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await wait(500)
const v = app.view,
  o = {},
  q = (s, root = document) => root.querySelector(s)
const P = (text, attrs = {}) => S.nodes.paragraph.create({ id: newId(), ...attrs }, text ? S.text(text) : null)
const set = (...nodes) => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, nodes))
const select = (from, to = from) => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, from, to)))
const button = (dlg, text) => [...dlg.querySelectorAll('button')].find(b => b.textContent.trim() === text)
const change = (field, value) => {
  if (field.type === 'checkbox') field.checked = value
  else field.value = value
  field.dispatchEvent(new Event('input', { bubbles: true }))
  field.dispatchEvent(new Event('change', { bubbles: true }))
}
const field = (dlg, name) => {
  const label = [...dlg.querySelectorAll('label')].find(x => x.textContent.trim().startsWith(name))
  return q('input,select', label) || q('input,select', label.nextElementSibling) || label.nextElementSibling
}
const cm = n =>
  Math.round(((n.attrs.indent * (n.attrs.size || app.meta.styles.para.body.size)) / 72) * 2.54 * 100) / 100

// ---- חלון הפסקה ----
set(
  P('ראשונה'),
  P('שנייה גדולה', { size: 26 }),
  S.nodes.bullet_list.create({ id: newId() }, S.nodes.list_item.create(null, P('פריט'))),
  P('סוף')
)
const upto = v.state.doc.child(0).nodeSize + v.state.doc.child(1).nodeSize + 5
select(2, upto)
runCommand('para_dialog')
await wait(500)
let dlg = q('.dlg.layout-paragraph')
o.pages = [...dlg.querySelectorAll('.tab2')].map(x => x.textContent)
change(field(dlg, 'לפני הטקסט'), '1.5')
change(field(dlg, 'שמור את שורות'), true)
change(field(dlg, 'עמוד חדש'), true)
change(field(dlg, 'ריווח שורות'), 'min')
o.preview = q('.office-para-preview', dlg).style.paddingInlineStart !== '0em'
await wait(300) // ביטול נפרד
button(dlg, 'החלה').click()
await wait(100)
const blocks = () => {
  const list = []
  v.state.doc.descendants(n => (n.isTextblock && list.push(n), !n.isTextblock))
  return list
}
o.indents = blocks().slice(0, 3).map(cm)
o.flags = blocks().map(n => [n.attrs.keepTogether, n.attrs.breakBefore, n.attrs.lineMin > 0].join())
runCommand('undo')
o.undone = blocks().length === 4 && blocks().every(n => n.attrs.indent == null && !n.attrs.breakBefore)

// "טאבים…" מחיל את מה שנבחר ופותח את החלון הבא
select(2)
runCommand('para_dialog')
await wait(500)
dlg = q('.dlg.layout-paragraph')
change(field(dlg, 'יישור'), 'center')
button(dlg, 'טאבים…').click()
await wait(400)
o.toTabs = [!!q('.dlg.para-tabs'), !q('.dlg.layout-paragraph'), blocks()[0].attrs.align]
q('.dlg.para-tabs .dlg-x').click()

// קביעה כברירת מחדל: הסגנון של פסקה רגילה, והפסקה בלי חריגה משלה
runCommand('para_dialog')
await wait(500)
button(q('.dlg.layout-paragraph'), 'קביעה כברירת מחדל').click()
await wait(200)
button([...document.querySelectorAll('.dlg')].at(-1), 'קביעה').click()
await wait(300)
o.default = [app.meta.styles.para.body.align, blocks()[0].attrs.align]
for (const x of document.querySelectorAll('.dlg-x')) x.click()

// ---- גבולות והצללה ----
set(P('אחת', { shade: '#ffeeaa' }), P('שתיים'), P('שלוש'))
select(2, v.state.doc.child(0).nodeSize + 3)
runCommand('borders_dialog')
await wait(300)
dlg = q('.dlg.para-borders')
change(field(dlg, 'סגנון הקו'), 'double')
change(field(dlg, 'עובי'), '1.5')
const press = side => q('.pb-' + side, dlg).click()
for (const side of ['right', 'top', 'between', 'top']) press(side)
o.pressed = [...dlg.querySelectorAll('.pb-side')]
  .filter(b => b.getAttribute('aria-pressed') === 'true')
  .map(b => b.dataset.side)
change(field(dlg, 'מימין'), '9')
button(dlg, 'אישור').click()
await wait(100)
o.borders = blocks().map(n => [n.attrs.edges ?? null, n.attrs.shade ?? null])
// הקו האחרון הוא גם הקו של הכפתור ברצועה
select(v.state.doc.content.size - 1)
runCommand('para_border_bottom')
o.remembered = blocks()[2].attrs.edges
// פתיחה ואישור בלי שינוי לא משנים דבר
const before = JSON.stringify(v.state.doc.toJSON())
runCommand('borders_dialog')
await wait(300)
button(q('.dlg.para-borders'), 'אישור').click()
o.untouched = JSON.stringify(v.state.doc.toJSON()) === before

// ---- סימני עיצוב ----
set(P('מילים עם רווחים\tוטאב ורווח\u00a0קשיח'), P('עוד שורה'))
await wait(600)
const rects = () => JSON.stringify([...v.dom.querySelectorAll('p.blk')].map(p => p.getBoundingClientRect()))
const size = rects()
if (!commands.get('show_marks').active()) runCommand('show_marks')
await wait(600)
const layer = q('.marks-layer'),
  ink = layer
    .getContext('2d')
    .getImageData(0, 0, layer.width, layer.height)
    .data.some((x, i) => i % 4 === 3 && x)
o.marks = [ink, rects() === size, getComputedStyle(layer).pointerEvents]
runCommand('show_marks')
await wait(300)
o.marksOff = !document.querySelector('.marks-layer')

// ---- מקומות שבהם הפקודות לא מתאימות ----
const ids = [
  'para_border_right',
  'borders_dialog',
  'tabs_dialog',
  'para_dialog',
  'sort_blocks',
  'move_up',
  'pl_keep',
  'page_break'
]
const tryAll = async () => {
  for (const id of ids) {
    await runCommand(id)
    await wait(60)
    for (const x of document.querySelectorAll('.dlg-x')) x.click()
  }
  return v.state.doc.childCount
}
const cell = t => S.nodes.table_cell.create(null, P(t))
set(P('לפני'), S.nodes.table.create(null, [S.nodes.table_row.create(null, [cell('א'), cell('ב')])]), P('אחרי'))
select(v.state.doc.child(0).nodeSize + 4)
o.inTable = await tryAll()
set(P('א'), S.nodes.divider.create({ id: newId() }), P('ב'))
v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, v.state.doc.child(0).nodeSize)))
o.onDivider = await tryAll()
set(P(''))
select(1)
o.empty = await tryAll()
return o
