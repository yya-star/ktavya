// פקדים מ"בית", "הוספה" ו"פריסה" שבבדיקת הפקודות הכללית רצים בלי ההקשר שלהם: טבלה (מיזוג, פיצול, כותרת חוזרת – גם
// בייצוא ל־Word), תמונה (גלישה, עיגון), רישיות באנגלית, הסרת קישור
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { zipParts } = await import('ky/src/io/docx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection, NodeSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const P = t => N.paragraph.create({ id: newId() }, t ? schema.text(t) : null)
const cell = t => N.table_cell.create(null, P(t))
const row = (...c) => N.table_row.create(null, c.map(cell))
const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const link = schema.marks.link?.create({ href: 'https://example.com' })
const doc = N.doc.create(null, [
  P('טבלה'),
  N.table.create(null, [row('א', 'ב'), row('ג', 'ד'), row('ה', 'ו')]),
  P('english Text'),
  N.image.create({ id: newId(), src: png, natW: 1, natH: 1 }),
  N.paragraph.create({ id: newId() }, link ? schema.text('קישור', [link]) : schema.text('קישור'))
])
addTab(makeTab(doc, example('writing').meta))
await wait(600)
const v = app.view
const find = name => {
  let at = null
  v.state.doc.descendants((n, p) => {
    if (at == null && n.type.name === name) at = p
    return at == null
  })
  return at
}
const cellsAt = () => {
  const t = find('table'),
    out = []
  v.state.doc.nodeAt(t).descendants((n, p) => {
    if (n.type.name === 'table_cell' || n.type.name === 'table_header') out.push(t + 1 + p)
  })
  return out
}
const o = {}
// מיזוג שני התאים של השורה הראשונה, ופיצול חזרה
let c = cellsAt()
// בחירת תאים בגרירה, כמו בעכבר
const box = pos => v.nodeDOM(pos)
const mouse = (type, pos) => {
  const r = box(pos).getBoundingClientRect()
  box(pos).dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: r.left + 5, clientY: r.top + 5, button: 0 }))
}
mouse('mousedown', c[0])
mouse('mousemove', c[1])
mouse('mouseup', c[1])
await wait(100)
o.cellSelection = !!v.state.selection.$anchorCell
runCommand('table_merge')
o.merged = v.state.doc.nodeAt(cellsAt()[0]).attrs.colspan
let bytes = new Uint8Array(await exportDOCX(v.state.doc, app.meta, {}).blob.arrayBuffer())
let xml = new TextDecoder().decode(await zipParts(bytes.buffer)('word/document.xml', true))
o.gridSpan = /<w:gridSpan w:val="2"\/>/.test(xml)
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, cellsAt()[0] + 2)))
runCommand('table_split')
// בתא ממוזג החלון מציע את מספר העמודות שמוזגו
document.querySelector('.dlg .btn.pri').click()
await wait(60)
o.split = cellsAt().length
// כותרת חוזרת עד השורה השנייה
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, cellsAt()[2] + 2)))
runCommand('table_header_through')
await wait(100)
o.headerCells = cellsAt().filter(p => v.state.doc.nodeAt(p).type.name === 'table_header').length
bytes = new Uint8Array(await exportDOCX(v.state.doc, app.meta, {}).blob.arrayBuffer())
xml = new TextDecoder().decode(await zipParts(bytes.buffer)('word/document.xml', true))
o.tblHeader = (xml.match(/<w:tblHeader\/>/g) || []).length
// תמונה: גלישה ועיגון
const img = find('image')
v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, img)))
runCommand('image_wrap')
await wait(300)
o.wrap = v.state.doc.nodeAt(find('image')).attrs.wrap
v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, find('image'))))
runCommand('image_anchor_top')
await wait(300)
o.anchor = v.state.doc.nodeAt(find('image')).attrs.anchor
// רישיות באנגלית
let en = null
v.state.doc.descendants((n, p) => {
  if (en == null && n.isText && n.text.startsWith('english')) en = p
})
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, en, en + 12)))
runCommand('case_upper')
o.upper = v.state.doc.textBetween(en, en + 12)
runCommand('case_lower')
o.lower = v.state.doc.textBetween(en, en + 12)
// הסרת קישור
let lp = null
v.state.doc.descendants((n, p) => {
  if (lp == null && n.isText && n.text === 'קישור') lp = p
})
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, lp + 2)))
runCommand('link_remove')
await wait(300)
o.linkLeft = v.state.doc.nodeAt(lp)?.marks.some(m => m.type.name === 'link') ?? null
return o
