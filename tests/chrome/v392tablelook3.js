// עיצוב טבלאות – חלונות וסרגל: סגנונות, גבולות והצללה, מאפיינים ושוליים, תפריט הלחיצה הימנית, ביאור פתוח בתוך טבלה.
// במסמך Word: הקווים של הקובץ מוצגים, קובץ שלא נערך נשאר זהה, ורק מה שהשתנה נכתב
const { app } = await import('ky/src/ctx.js')
const { commands, runCommand } = await import('ky/src/commands.js')
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { cellSelection } = await import('ky/src/editor/cellselection.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { pen } = await import('ky/src/commands/tableborders.js')
const { wordCommandLimit } = await import('ky/src/commands/availability.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const P = t => N.paragraph.create({ id: newId() }, t ? schema.text(t) : null)
const cell = t => N.table_cell.create(null, P(t))
const o = {}

let v
const table = () => {
  let found = null
  v.state.doc.forEach((n, pos) => n.type.name === 'table' && (found ??= { n, pos }))
  return found
}
const place = (r, c) => {
  let pos = table().pos + 2
  for (let i = 0; i < r; i++) pos += table().n.child(i).nodeSize
  for (let i = 0; i < c; i++) pos += table().n.child(r).child(i).nodeSize
  return pos
}
const caret = (r, c) => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, place(r, c) + 2)))
const pick = (a, b) => v.dispatch(v.state.tr.setSelection(cellSelection(v.state.doc, place(...a), place(...b))))
const at = (r, c) => table().n.child(r).child(c).attrs
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const ask = async id => {
  runCommand(id)
  await wait(250)
  return dlg()
}
const press = async (root = dlg()) => {
  root.querySelector('.btn.pri').click()
  await wait(80)
}
const choose = (field, value) => {
  field.value = value
  field.dispatchEvent(new Event('change', { bubbles: true }))
}
const type = (field, value) => {
  field.value = value
  field.dispatchEvent(new Event('input', { bubbles: true }))
}
const grid = () =>
  N.table.create(
    null,
    [0, 1, 2].map(r =>
      N.table_row.create(
        null,
        [0, 1, 2].map(c => cell('תא ' + r + c))
      )
    )
  )

F.addTab(F.makeTab(N.doc.create(null, [P('לפני'), grid(), P('אחרי')]), newDocMeta('טבלאות')))
v = app.view
await wait(400)
caret(0, 0)

// ---------- חלון הסגנונות: כל בחירה מוחלת מיד, והמיקוד נשאר בחלון ----------
const styles = await ask('table_styles')
o.styles = [styles.querySelectorAll('.tl-cell').length, styles.querySelectorAll('.tl-cell svg').length]
styles.querySelector('[data-look=book]').click()
styles.querySelector('[data-look-part=total]').click()
o.stylesPick = [
  table().n.attrs.look,
  styles.querySelector('[data-look=book]').getAttribute('aria-pressed'),
  styles.contains(document.activeElement)
]
styles.querySelectorAll('.dlg-foot .btn')[1].click()
await wait(80)
o.stylesClear = [table().n.attrs.look, document.contains(styles)]
await press(styles)
o.stylesClosed = document.contains(styles)

// ---------- גבולות והצללה ----------
// "ללא הצללה" בטבלה עם פסים: התא שקוף, ולא חוזר לצבע הסגנון
await wait(650)
runCommand('table_opt_rows')
caret(0, 1)
const shade = await ask('table_fill')
shade.querySelectorAll('.dlg-foot .btn')[1].click()
await wait(80)
o.noFill = [
  at(0, 1).background,
  ...[0, 1].map(c => getComputedStyle(v.dom.querySelectorAll('table tr td')[c]).backgroundColor)
]
runCommand('table_look_clear')
pick([1, 1], [2, 2])
Object.assign(pen, { style: 'single', width: 0.5, color: '#000000' })
const borders = await ask('table_borders_dialog')
choose(borders.querySelector('[data-pen=style]'), 'dashed')
choose(borders.querySelector('[data-pen=width]'), '2.25')
borders.querySelectorAll('.tb-preset')[1].click()
borders.querySelector('.tb-side[data-side=h]').click()
borders.querySelector('.tb-hit[data-side=left]').dispatchEvent(new MouseEvent('click', { bubbles: true }))
type(borders.querySelector('[type=color]:not(.pen-more)'), '#dceaf7')
o.bordersShown = [...borders.querySelectorAll('.tb-side[aria-pressed=true]')].map(b => b.dataset.side)
await press(borders)
o.borders = [at(1, 1), at(2, 2)].map(a => [a.edges, a.background])
o.bordersPen = document.querySelector('.ribbon [data-pen=style]')?.value ?? pen.style
runCommand('undo')
o.bordersUndo = [at(1, 1).edges, at(2, 2).background]
// תא אחד: אין קווים פנימיים; "כל הטבלה" פותחת אותם
caret(0, 0)
const one = await ask('table_borders_dialog')
const inner = () => one.querySelector('.tb-side[data-side=v]').disabled
o.scope = [inner()]
choose([...one.querySelectorAll('select')].at(-1), 'table')
o.scope.push(inner())
one.querySelectorAll('.tb-preset')[0].click()
await press(one)
o.scopeNone = [at(0, 0).edges, at(2, 2).edges]
runCommand('table_borders_all')

// ---------- מאפיינים: כיוון, הזחה, שוליים; "שולי התא" פותח את לשונית התא ----------
caret(1, 1)
const full = v.dom.querySelector('table').offsetWidth
const props = await ask('table_margins')
const panels = props.querySelectorAll('[role=tabpanel]')
o.marginsTab = [...panels].map(p => !p.hidden)
const [whole, , , inCell] = panels
const pads = root => root.querySelectorAll('.pad-fields input')
o.padsOff = [...pads(inCell)].map(f => f.disabled)
inCell.querySelector('[type=checkbox]').click()
;[0.5, 0.3, 0.5, 0.1].forEach((cm, i) => type(pads(inCell)[i], cm))
choose(inCell.querySelectorAll('select')[1], 'down')
whole.querySelector('[type=checkbox]').click()
type(pads(whole)[1], 0.4)
type(whole.querySelectorAll('[type=number]')[1], 2)
await press(props)
o.props = {
  cell: [at(1, 1).pad, at(1, 1).turn, at(0, 0).pad],
  table: [table().n.attrs.pad, table().n.attrs.indent],
  narrower: Math.round(((full - v.dom.querySelector('table').offsetWidth) * 25.4) / 96)
}
const direction = await ask('table_props')
choose(direction.querySelectorAll('select')[2], 'ltr')
await press(direction)
o.direction = [table().n.attrs.dir, getComputedStyle(v.dom.querySelector('table')).direction]

// ---------- תפריט הלחיצה הימנית ----------
const td = v.dom.querySelector('td p'),
  box = td.getBoundingClientRect()
td.dispatchEvent(
  new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: box.right - 4, clientY: box.top + 5 })
)
await wait(80)
o.menu = [...document.querySelectorAll('.menu > .mi')].map(m => m.textContent.replace(/[▸◂◀▶]/g, '').trim())
document.querySelector('.menu').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

// ---------- מסמך Word ----------
const src = Uint8Array.from(atob(window.FIXW['wordstyles.docx']), c => c.charCodeAt(0))
await F.openFile(new File([src], 'wordstyles.docx'))
await wait(1200)
v = app.view
const save = async () => {
  const { bytes, report } = await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)
  const xml = new TextDecoder().decode(await zipParts(bytes.buffer)('word/document.xml', true))
  return { bytes, report, xml, table: /<w:tbl>[\s\S]*?<\/w:tbl>/.exec(xml)?.[0] || '' }
}
const before = await save()
o.word = {
  file: before.table.match(/<w:tblPr>[\s\S]*?<\/w:tblPr>/)[0],
  attrs: Object.fromEntries(Object.entries(table().n.attrs).filter(([, x]) => x !== null)),
  edges: at(0, 0).edges,
  same: (await readDocx(before.bytes.buffer, { word: true })).doc.childCount === v.state.doc.childCount,
  rewritten: before.report.rewritten
}
caret(0, 0)
o.wordOff = ['table_styles', 'table_look_clear', 'table_opt_header'].map(id => !!wordCommandLimit(id, docState))
o.wordRun = [runCommand('table_opt_rows'), table().n.attrs.look, runCommand('undo'), table().n.attrs.look]
Object.assign(pen, { style: 'single', width: 3, color: '#c00000' })
runCommand('table_edge_left')
runCommand('table_turn')
runCommand('table_place_bottom_center')
const drawn = await save()
const cells = drawn.table.match(/<w:tcPr>[\s\S]*?<\/w:tcPr>/g)
o.wordDrawn = {
  first: cells[0],
  neighbour: cells[1],
  others:
    cells.slice(2).join() ===
    before.table
      .match(/<w:tcPr>[\s\S]*?<\/w:tcPr>/g)
      .slice(2)
      .join(),
  props: /<w:tblPr>[\s\S]*?<\/w:tblPr>/.exec(drawn.table)[0] === o.word.file
}
const reopened = (await readDocx(drawn.bytes.buffer, { word: true })).doc
const again = reopened.content.content.find(n => n.type.name === 'table')
o.wordAgain = [again.child(0).child(0).attrs, again.child(0).child(1).attrs].map(a => [a.edges, a.turn, a.valign])
await wait(650)
runCommand('table_borders_none')
runCommand('table_props')
await wait(250)
choose(dlg().querySelectorAll('select')[2], 'ltr')
await press()
const none = await save()
o.wordNone = {
  props: /<w:tblPr>[\s\S]*?<\/w:tblPr>/.exec(none.table)[0],
  cells: (none.table.match(/<w:tcBorders>[\s\S]*?<\/w:tcBorders>/g) || []).length
}
const plain = (await readDocx(none.bytes.buffer, { word: true })).doc.content.content.find(n => n.type.name === 'table')
o.wordNoneAgain = [plain.attrs.borders, plain.attrs.dir, plain.child(0).child(0).attrs.edges]
// טבלה עם סגנון שהודבקה מחיבור רגיל: המראה בסגנון שב־styles.xml, והתאים והטקסט נקיים (v432wordlooks)
const pasted = N.table.create({ look: 'band-blue header rows' }, grid().content)
v.dispatch(v.state.tr.insert(v.state.doc.content.size, pasted))
const mixed = await save()
const last = mixed.xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g).at(-1)
o.wordPasted = [
  last.includes('w:fill="1F4E79"'),
  /<w:color w:val="FFFFFF"\/>/i.test(last),
  last.includes('w:tblStyle'),
  new TextDecoder()
    .decode(await zipParts(mixed.bytes.slice().buffer)('word/styles.xml', true))
    .includes('w:fill="1F4E79"'),
  !new DOMParser().parseFromString(mixed.xml, 'application/xml').querySelector('parsererror')
]
return o
