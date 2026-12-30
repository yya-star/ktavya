// טבלאות – הוספה, המרה וחישוב: חלון הוספת טבלה, טבלאות מהירות, המרת טקסט לטבלה ובחזרה (עם עיצוב וביאורים), נוסחה,
// חלון המאפיינים, תפריט הלחיצה הימנית ודפי הכתיבה עם תאים ממוזגים
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { readNumber, showNumber } = await import('ky/src/doc/tableformula.js')
const { services } = await import('ky/src/ctx/services.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const P = (...c) =>
  N.paragraph.create(
    { id: newId() },
    c.map(x => (typeof x === 'string' ? schema.text(x) : x))
  )
const cell = (t, a, head) => N[head ? 'table_header' : 'table_cell'].create(a, t ? P(t) : P())
const row = (...cells) => N.table_row.create(null, cells)
const o = {}

let v
const open = async (...blocks) => {
  F.addTab(F.makeTab(N.doc.create(null, blocks), newDocMeta('טבלאות')))
  v = app.view
  await wait(400)
}
const blocks = () => v.state.doc.content.content.map(n => n.type.name + (n.textContent ? ':' + n.textContent : ''))
const table = () => {
  let found = null
  v.state.doc.forEach((n, pos) => n.type.name === 'table' && (found ??= { n, pos }))
  return found
}
const dump = () => table().n.content.content.map(r => r.content.content.map(c => c.textContent).join('|'))
const select = (from, to) => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, from, to)))
const caretIn = text => {
  let at = null
  v.state.doc.descendants((n, pos) => {
    if (at === null && n.isTextblock && n.textContent === text) at = pos
  })
  select(at + 1)
}
const all = () => select(1, v.state.doc.content.size - 1)
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const press = async () => {
  dlg().querySelector('.btn.pri').click()
  await wait(80)
}
const choose = (el, value) => {
  el.value = value
  el.dispatchEvent(new Event('change', { bubbles: true }))
}
const type = (el, value) => {
  el.focus()
  el.value = value
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

// ---------- חלון הוספת טבלה: במקום הפסקה הריקה, ועם רוחב ----------
await open(P('לפני'), P(), P('אחרי'))
select(7)
runCommand('table_choose')
await wait(60)
choose(dlg().querySelector('select'), 'contents')
dlg().querySelector('[data-col="2"][data-row="3"]').click()
await wait(80)
o.insert = {
  blocks: blocks(),
  fit: table().n.attrs.fit,
  rows: dump().length,
  inCell: v.state.selection.$from.depth === 4
}
runCommand('undo')
o.insertUndo = blocks()
await open(P('פסקה עם טקסט'))
select(5)
runCommand('table_choose')
await wait(60)
choose(dlg().querySelector('select'), 'fixed')
dlg().querySelector('[type=checkbox]').checked = true
await press()
o.insertFixed = {
  blocks: blocks(),
  width: table()
    .n.child(0)
    .content.content.map(c => c.attrs.colwidth),
  header: table().n.child(0).child(0).type.name
}

// ---------- טבלאות מהירות ----------
o.quick = {}
for (const kind of ['list', 'week', 'month']) {
  await open(P())
  runCommand('table_quick_' + kind)
  const t = table().n
  // מספר השבועות בלוח תלוי בחודש
  o.quick[kind] = [
    t.child(0).childCount,
    kind === 'month' ? t.childCount >= 5 : t.childCount,
    blocks()[0].split(':')[0]
  ]
}
const today = new Date(),
  days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate(),
  filled = table().n.textContent.match(/\d+/g)
o.monthDays = filled.length === days && filled.at(-1) === String(days)

// ---------- טקסט לטבלה: זיהוי המפריד, עיצוב וביאורים ----------
const note = () => N.note.create({ id: newId('n'), sys: 's1' }, schema.text('ביאור, עם פסיק'))
const bold = t => schema.text(t, [schema.marks.bold.create()])
const fields = () => [...dlg().querySelectorAll('[type=number]')].map(i => i.value)
const chosen = () => dlg().querySelector('[type=radio]:checked').value
await open(P('שם\tכמות\tהערה'), P(bold('מודגש'), '\t12', note(), '\tסוף'), P('חסר\t7'))
all()
runCommand('text_to_table')
o.tabs = { columns: fields(), rows: dlg().querySelector('output').textContent, tab: chosen() === '\t' }
await press()
o.tabsTable = dump()
const cellAt = (r, c) => table().n.child(r).child(c).firstChild
o.tabsKeeps = [
  cellAt(1, 0).firstChild.marks.map(m => m.type.name),
  cellAt(1, 1).content.content.map(n => n.type.name),
  table().n.child(2).childCount
]
o.noteShown = !!v.dom.querySelector('table .nref')
runCommand('undo')
o.tabsUndo = blocks().length

await open(P('ראובן, 5'), P('שמעון, 6'), P('לוי, 7'))
all()
runCommand('text_to_table')
o.comma = [fields(), chosen()]
await press()
o.commaTable = dump()
await open(P('א'), P('ב'), P('ג'), P('ד'), P('ה'))
all()
runCommand('text_to_table')
type(dlg().querySelector('[type=number]'), 2)
o.paragraphRows = dlg().querySelector('output').textContent
await press()
o.paragraphTable = dump()
// תו אחר
await open(P('א/ב'), P('ג/ד'))
all()
runCommand('text_to_table')
type(dlg().querySelector('.tc-other'), '/')
await press()
o.otherTable = dump()

// ---------- טבלה לטקסט ----------
const two = N.table_cell.create(null, [P('ב', note()), P('שנייה')])
await open(P('לפני'), N.table.create(null, [row(cell('א'), two), row(cell('ג'), cell('ד'))]), P('סוף'))
caretIn('א')
runCommand('table_to_text')
await press()
o.toText = blocks().map(b => b.replaceAll('\t', '→'))
o.toTextNote = v.state.doc.child(1).content.content.map(n => n.type.name)
runCommand('undo')
caretIn('א')
runCommand('table_to_text')
dlg().querySelector('[value=""]').click()
await press()
o.toParagraphs = blocks()

// ---------- נוסחה ----------
const numbers = () =>
  N.table.create(null, [
    row(cell('2024', null, true), cell('סכום', null, true)),
    row(cell('1,200'), cell('5')),
    row(cell('₪ 300.5'), cell('טקסט')),
    row(cell('(100)'), cell('7')),
    row(cell(''), cell('סך'))
  ])
await open(numbers(), P('סוף'))
caretIn('')
runCommand('table_formula')
o.formula = {
  side: dlg().querySelectorAll('select')[1].value,
  result: dlg().querySelector('.tc-result').textContent
}
choose(dlg().querySelectorAll('select')[2], '#,##0.00')
await press()
o.formulaCell = dump().at(-1)
// הפעלה חוזרת מחליפה את התוצאה הקודמת
caretIn('1,400.50')
runCommand('table_formula')
choose(dlg().querySelector('select'), 'COUNT')
await press()
o.formulaAgain = dump().at(-1)
o.numbers = ['1,234', '12-', '5%', 'שלוש', '', '1,23', '\u200f45 ש״ח', '.5'].map(readNumber)
o.formats = ['general', '#,##0', '0.00', '0%'].map(f => showNumber(1234.567, f))

// ---------- חלון המאפיינים: כל השינויים בפעולה אחת ----------
await open(numbers(), P('סוף'))
caretIn('1,200')
runCommand('table_props')
await wait(250)
o.tabNames = [...dlg().querySelectorAll('[role=tab]')].map(t => t.textContent)
const [whole, line, column, inCell] = dlg().querySelectorAll('[role=tabpanel]')
o.where = [line, column].map(p => p.querySelector('.hint').textContent)
choose(whole.querySelector('select'), 'fixed')
whole.querySelector('[type=number]').value = 10
choose(whole.querySelectorAll('select')[1], 'center')
line.querySelector('[type=number]').value = 1.2
choose(line.querySelector('select'), 'exact')
line.querySelector('[type=checkbox]').click()
choose(inCell.querySelector('select'), 'middle')
await press()
const t = table().n
o.props = {
  table: [t.attrs.fit, t.attrs.align],
  total: Math.round(t.child(0).content.content.reduce((a, c) => a + c.attrs.colwidth[0], 0) / 37.795),
  rows: t.content.content.map(r => [r.attrs.height, r.attrs.rule, r.attrs.split]).slice(0, 3),
  valign: [t.child(1).child(0).attrs.valign, t.child(1).child(1).attrs.valign]
}
runCommand('undo')
o.propsUndo = [table().n.attrs.align, table().n.child(1).attrs.height]

// ---------- תפריט הלחיצה הימנית ----------
const td = v.dom.querySelector('td p'),
  box = td.getBoundingClientRect()
td.dispatchEvent(
  new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: box.right - 4, clientY: box.top + 5 })
)
await wait(80)
o.menu = [...document.querySelectorAll('.menu > .mi')].map(m => m.textContent.replace(/[▸◂◀▶]/g, '').trim())
document.querySelector('.menu').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

// ---------- דפי הכתיבה: תאים שמחוברים לגובה לא נחתכים בין עמודים, והכותרת חוזרת ----------
const group = i => [row(cell('קבוצה ' + i, { rowspan: 3 }), cell('ראשונה')), row(cell('שנייה')), row(cell('שלישית'))]
await open(
  N.table.create({ fit: 'contents' }, [
    row(cell('כותרת', null, true), cell('פירוט', null, true)),
    ...Array.from({ length: 14 }, (_, i) => group(i)).flat()
  ]),
  P('סוף')
)
app.ui.writeLayout('pages')
const pw = services.pageWrite
for (let i = 0, same = 0, was = ''; i < 60 && same < 5; i++) {
  await wait(100)
  const now = pw.pages.length + '/' + pw.lastMs
  same = now === was ? same + 1 : 0
  was = now
}
const trs = [...v.dom.querySelector('table').rows],
  breaks = trs.filter(r => r.classList.contains('pw-w'))
o.pages = {
  cut: breaks.length > 0,
  // השורה שאחרי כל גבול עמוד פותחת קבוצה
  whole: breaks.every(r => trs[trs.indexOf(r) + 1].cells[0].textContent.startsWith('קבוצה')),
  heads: v.dom.querySelectorAll('.pw-headrep').length === breaks.length,
  narrow: v.dom.querySelector('table').offsetWidth < v.dom.clientWidth / 2
}
return o
