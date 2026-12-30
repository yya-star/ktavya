// מעבר עמוד וטור במקום הסמן (באמצע פסקה, בתחילתה, בסופה ובתוך רשימה), העברה של פסקאות, פריטים ושורות,
// מיון לפי שני מפתחות, תאריך ושורת כותרת, ופקודות "יחד" ו"עמוד חדש" על כל הבחירה, כולל דפי הכתיבה
const { app } = await import('ky/src/ctx.js')
const { runCommand, shortcutMap } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { services } = await import('ky/src/ctx/services.js')
const { dateIn } = await import('ky/src/commands/sortkeys.js')
const { TextSelection, NodeSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await wait(500)
const v = app.view,
  o = {},
  N = S.nodes
const P = (text, attrs = {}) => N.paragraph.create({ id: newId(), ...attrs }, text ? S.text(text) : null)
const item = text => N.list_item.create(null, P(text))
const list = (...texts) => N.ordered_list.create({ id: newId(), kind: 'decimal' }, texts.map(item))
const row = (...texts) =>
  N.table_row.create(
    null,
    texts.map(t => N.table_cell.create(null, P(t)))
  )
const table = (...rows) =>
  N.table.create(
    null,
    rows.map(r => row(...r))
  )
const set = (...nodes) => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, nodes))
const find = text => {
  let at = null
  v.state.doc.descendants((n, p) => {
    if (at == null && n.isText && n.text.includes(text)) at = p + n.text.indexOf(text)
  })
  return at
}
const select = (from, to = from, add = 0) =>
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, find(from), find(to) + add)))
const show = n =>
  n.isTextblock
    ? n.textContent + (n.attrs.breakBefore ? '^' : '')
    : n.childCount
      ? '[' + n.content.content.map(show).join(' ') + ']'
      : n.type.name
const doc = () => v.state.doc.content.content.map(show).join(' | ')
const here = () => v.state.selection.$from.parent.textContent + ':' + v.state.selection.$from.parentOffset

// ---- מעבר עמוד ----
const START = { lead: 2, firstIndent: 1.5, spaceAfter: 9, dropcap: true }
const breaks = async (text, id = 'page_break', make = () => set(P('ראשון שני', START), P('סוף'))) => {
  make()
  select(text)
  if (text === 'סוף')
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, v.state.doc.content.size - 1)))
  await wait(650)
  runCommand(id)
  const result = [doc(), here()]
  runCommand('undo')
  return [...result, doc()]
}
o.middle = await breaks('שני')
o.start = await breaks('ראשון')
o.end = await breaks('סוף')
o.column = await breaks('שני', 'column_break')
set(P('ראשון שני', START), P('סוף'))
select('שני')
runCommand('page_break')
const rest = v.state.doc.child(2).attrs,
  head = v.state.doc.child(0).attrs
o.rest = [rest.firstIndent, rest.lead, rest.dropcap, rest.spaceAfter, rest.id !== head.id, head.firstIndent, head.lead]
const lists = () => set(P('לפני'), list('פריט אחד', 'פריט שני', 'פריט שלישי'), P('אחרי'))
o.itemMiddle = await breaks('שני', 'page_break', lists)
o.itemStart = await breaks('פריט שני', 'page_break', lists)
o.cell = await breaks('ב', 'page_break', () => set(table(['א', 'ב']), P('אחרי')))

// דפי הכתיבה: פריט שמתחיל עמוד חדש
const pageOf = text => {
  const { pages, pageEls, paper } = services.pageWrite,
    y = v.coordsAtPos(find(text) + 1).top
  let top = paper.getBoundingClientRect().top
  return pages.findIndex(p => {
    const e = pageEls.get(p.uid),
      bottom = (e.gap?.offsetHeight ? e.gap : e.foot).getBoundingClientRect().bottom
    const inside = y >= top && y < bottom
    top = bottom
    return inside
  })
}
lists()
select('פריט שני')
runCommand('page_break')
await wait(1200)
o.itemPages = ['פריט אחד', 'פריט שני', 'אחרי'].map(pageOf)

// ---- "שורות יחד", "עמוד חדש" ו"עם הבאה" על כל הבחירה ----
set(P('אחת'), P('שתיים'), list('בפריט'), P('ארבע'))
select('אחת', 'בפריט', 2)
const flags = k => {
  const out = []
  v.state.doc.descendants(n => {
    if (n.isTextblock) out.push(n.attrs[k])
  })
  return out
}
for (const id of ['pl_keep', 'pl_break', 'pl_keepnext']) await Promise.resolve(runCommand(id))
await wait(300)
o.flags = [flags('keepTogether'), flags('breakBefore'), flags('keepNext')]
runCommand('pl_break')
await wait(200)
o.flagsOff = flags('breakBefore')
const long = 'מילים רבות בשורה הזאת כדי למלא. '.repeat(14)
const filler = Array.from({ length: 11 }, (_, i) => P('מילוי' + i + ' ' + long))
const split = async attrs => {
  set(...filler, P('צמודה', attrs.first), P('ארוכה ' + long + 'סיום', attrs.second), P('אחרונה'))
  await wait(1200)
  return ['צמודה', 'ארוכה', 'סיום'].map(pageOf)
}
let count = 11
while (count > 4) {
  // מקצרים את המילוי עד שהפסקה הארוכה נחתכת בין שני עמודים
  const [a, b, c] = await split({})
  if (b !== c && a === b) break
  filler.pop()
  count--
}
o.splitUsual = await split({})
o.splitKept = await split({ second: { keepTogether: true } })
o.splitChained = await split({ first: { keepNext: true }, second: { keepTogether: true } })

// ---- העברה ----
const moved = async (id, make, from, to = from, add = 0) => {
  make()
  select(from, to, add)
  await wait(650)
  runCommand(id)
  const result = [doc(), v.state.selection.$from.parent.textContent]
  runCommand('undo')
  return [...result, doc() === (make(), doc())]
}
const four = () => set(P('א'), P('ב'), P('ג'), P('ד'))
o.moveOne = await moved('move_down', four, 'א')
o.moveTwo = await moved('move_up', four, 'ב', 'ג', 1)
o.moveEdge = await moved('move_up', four, 'א', 'ב', 1)
const inList = () => set(P('א'), list('אחד', 'שניים', 'שלושה'), P('ד'))
o.moveItem = await moved('move_up', inList, 'שלושה')
o.moveItemEdge = await moved('move_up', inList, 'אחד')
const rows = () => set(P('א'), table(['1', 'x'], ['2', 'y'], ['3', 'z']), P('ד'))
o.moveRow = await moved('move_down', rows, 'x')
o.keys = ['Alt-Shift-ArrowUp', 'Alt-Shift-ArrowDown', 'Alt-ArrowUp', 'Mod-Shift-8'].map(k => shortcutMap()[k])

// ---- מיון ----
const sort = async (...choices) => {
  runCommand('sort_blocks')
  await wait(150)
  const dlg = document.querySelector('.dlg.office-tools'),
    fields = [...dlg.querySelectorAll('.sort-key select')]
  for (const [i, value] of choices.entries())
    if (value != null) {
      fields[i].value = value
      fields[i].dispatchEvent(new Event('change', { bubbles: true }))
    }
  const header = dlg.querySelector('.sort-form input[type=checkbox]')
  const info = [
    dlg.querySelector('h2').textContent,
    fields.length,
    header.checked,
    dlg.querySelector('.action-preview').children.length
  ]
  dlg.querySelector('.dlg-foot .pri').click()
  await wait(100)
  document.querySelector('.dlg-x')?.click()
  return [info, doc()]
}
set(P('תמר 5'), P('אלון 12'), P('גפן 7'), P('כותרת'))
select('תמר', 'גפן', 1)
o.sortText = await sort('text', 'desc')
set(P('ב\t2'), P('א\t2'), P('ג\t1'))
select('ב', 'ג', 1)
o.sortFields = await sort('1', 'number', 'asc', '0', 'text', 'asc')
const people = N.table.create(null, [
  N.table_row.create(
    null,
    ['שם', 'נולד'].map(t => N.table_header.create(null, P(t)))
  ),
  row('ראובן', '3/5/2020'),
  row('שמעון', '1.2.2019'),
  row('לוי', ''),
  row('יהודה', '2019-02-01')
])
set(P('לפני'), people)
select('שמעון')
o.sortTable = await sort('1', 'date', 'desc', '0', 'text', 'asc')
o.dates = [
  dateIn('3/5/2020') > dateIn('28/4/2020'),
  dateIn('12 במרץ 2024') === dateIn('12.3.24'),
  dateIn('ט״ו בשבט תשפ״ד') < dateIn('י׳ בניסן תשפ״ד'),
  dateIn('כ״ט באלול תשפ״ג') < dateIn('א׳ בתשרי תשפ״ד'),
  Number.isNaN(dateIn('סתם'))
]
// בחירה של תמונה או מפריד לא נופלת
set(P('א'), N.divider.create({ id: newId() }), P('ב'))
v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, v.state.doc.child(0).nodeSize)))
runCommand('move_up')
o.divider = doc()
return o
