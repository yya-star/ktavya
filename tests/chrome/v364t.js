// טבלאות: Tab בין תאים (ושורה חדשה בתא האחרון), רוחב עמודות בגרירה, ורוחב שנשמר בייצוא ל־Word ונקרא בחזרה
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { zipParts, readDocx } = await import('ky/src/io/docx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const { columnWidths } = await import('ky/src/doc/tablewidths.js')
const { runCommand } = await import('ky/src/commands.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const P = t => N.paragraph.create({ id: newId() }, t ? schema.text(t) : null)
const row = (...c) =>
  N.table_row.create(
    null,
    c.map(t => N.table_cell.create(null, P(t)))
  )
addTab(
  makeTab(
    N.doc.create(null, [P('לפני'), N.table.create(null, [row('א', 'ב'), row('ג', 'ד')]), P('אחרי')]),
    example('writing').meta
  )
)
await wait(600)
const v = app.view
const tablePos = () => {
  let at = null
  v.state.doc.descendants((n, p) => {
    if (at == null && n.type.name === 'table') at = p
    return at == null
  })
  return at
}
const key = (k, shift = false) =>
  v.dom.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey: shift, bubbles: true, cancelable: true }))
const o = {}
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, tablePos() + 4)))
v.focus()
key('Tab')
o.tab = v.state.doc.textBetween(v.state.selection.from, v.state.selection.to)
key('Tab', true)
o.shiftTab = v.state.doc.textBetween(v.state.selection.from, v.state.selection.to)
key('Tab')
key('Tab')
key('Tab')
key('Tab')
o.rowsAfterLastTab = v.state.doc.nodeAt(tablePos()).childCount
o.inNewRow = v.state.selection.$from.index(v.state.selection.$from.depth - 3) === 2
// גרירת קו העמודה הראשונה (בטבלה מימין לשמאל הקו של התא הראשון – בצד שמאל שלו)
const td = v.dom.querySelector('table td')
const r = td.getBoundingClientRect()
const before = Math.round(r.width)
const fire = (type, x, target = td) =>
  target.dispatchEvent(
    new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: r.top + 5, button: 0 })
  )
fire('mousemove', r.left + 1)
o.hoverCursor = v.dom.classList.contains('col-resize-hover')
fire('mousedown', r.left + 1)
o.guide = !!document.querySelector('.col-resize-guide')
document.dispatchEvent(new MouseEvent('mousemove', { clientX: r.left - 60, clientY: r.top + 5 }))
document.dispatchEvent(new MouseEvent('mouseup', { clientX: r.left - 60, clientY: r.top + 5 }))
await wait(100)
const widths = columnWidths(v.state.doc.nodeAt(tablePos()))
o.widened = widths[0] - before
o.allSet = widths.every(w => w > 0)
o.keptTotal =
  Math.abs(widths.reduce((a, b) => a + b, 0) - Math.round(v.dom.querySelector('table').parentElement.clientWidth)) < 40
o.shownWidth = Math.abs(v.dom.querySelector('table td').getBoundingClientRect().width - widths[0]) < 3
// ייצוא ל־Word וחזרה
const bytes = new Uint8Array(await exportDOCX(v.state.doc, app.meta, {}).blob.arrayBuffer())
const xml = new TextDecoder().decode(await zipParts(bytes.buffer)('word/document.xml', true))
o.gridCols = [...xml.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map(m => Math.round(m[1] / 15))
o.fixed = xml.includes('<w:tblLayout w:type="fixed"/>')
const back = await readDocx(bytes.buffer)
let t2 = null
back.doc.descendants(n => {
  if (!t2 && n.type.name === 'table') t2 = n
  return !t2
})
o.roundTrip = JSON.stringify(columnWidths(t2)) === JSON.stringify(widths)
// מראה: גבולות, יישור בתא ויישור הטבלה – בעורך ובייצוא, ופיזור עמודות
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, tablePos() + 4)))
runCommand('table_borders_horiz')
runCommand('table_valign_middle')
runCommand('table_align_center')
await wait(100)
const tbl = v.dom.querySelector('table')
o.dom = [tbl.dataset.borders, tbl.dataset.align, getComputedStyle(tbl.querySelector('td')).verticalAlign]
const { setWidths } = await import('ky/src/editor/tablewidth.js')
setWidths(v, tablePos(), [150, 150])
await wait(100)
const cs = getComputedStyle(v.dom.querySelector('table'))
o.centered = Math.abs(parseFloat(cs.marginLeft) - parseFloat(cs.marginRight)) < 2 && parseFloat(cs.marginLeft) > 100
runCommand('table_even')
const even = columnWidths(v.state.doc.nodeAt(tablePos()))
o.even = even.every(w => Math.abs(w - even[0]) <= 1)
const x2 = new TextDecoder().decode(
  await zipParts(new Uint8Array(await exportDOCX(v.state.doc, app.meta, {}).blob.arrayBuffer()).buffer)(
    'word/document.xml',
    true
  )
)
o.xml = {
  insideV: /<w:insideV w:val="nil"\/>/.test(x2),
  insideH: /<w:insideH w:val="single"/.test(x2),
  jc: x2.includes('<w:jc w:val="center"/><w:tblBorders>'),
  vAlign: (x2.match(/<w:vAlign w:val="center"\/>/g) || []).length
}
// תפריטי "כלי טבלה" ברצועה: שתי קבוצות כשהסמן בטבלה
document.querySelector('.rtab[data-tab="insert"]')?.click()
await wait(300)
o.groups = ['i_tbl', 'i_tlay'].map(g => !!document.querySelector('.ribbon [data-g="' + g + '"]'))
return o
