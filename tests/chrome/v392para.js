// גבולות לכל צד של הפסקה, מסגרת אחת לפסקאות רצופות, הצללה בתאים, ריווח שורות והוספה או הסרה של רווח:
// הפקודות, המראה בעורך ובשני מנועי העימוד, ביטול, שמירה, העתקה וסבב Word. הערכים הישנים של border נשארים כמו שהיו
const { app } = await import('ky/src/ctx.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { switchTemplate } = await import('ky/src/doc/model.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { DOMParser, DOMSerializer } = await import('prosemirror-model')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await wait(500)
const v = app.view,
  o = {},
  long = 'מילים רבות בשורה הזאת '.repeat(12)
const P = (attrs, text) => S.nodes.paragraph.create({ id: newId(), ...attrs }, S.text(text))
const set = nodes => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, nodes))
const pos = i => {
  let at = 0
  for (let k = 0; k < i; k++) at += v.state.doc.child(k).nodeSize
  return at
}
const select = (i, j = i) =>
  v.dispatch(
    v.state.tr.setSelection(
      TextSelection.create(v.state.doc, pos(i) + 2, i === j ? pos(i) + 2 : pos(j) + v.state.doc.child(j).nodeSize - 2)
    )
  )
const attr = (i, key) => v.state.doc.child(i).attrs[key]

// ---- כל צד נדלק ונכבה לחוד, בכל הפסקאות שבבחירה ----
set([
  P({}, 'ראשונה ' + long),
  P({}, 'שנייה ' + long),
  P({}, 'שלישית'),
  P({ border: 'box' }, 'ישנה'),
  P({ border: 'box' }, 'ישנה')
])
select(0, 1)
for (const side of ['right', 'left', 'top']) runCommand('para_border_' + side)
o.sides = [attr(0, 'edges'), attr(1, 'edges') === attr(0, 'edges'), attr(2, 'edges')]
o.active = ['right', 'bottom', 'box'].map(k => commands.get('para_border_' + k).active(v.state))
await wait(700) // ביטול נפרד
runCommand('para_border_left')
o.leftOff = attr(0, 'edges')
runCommand('undo')
runCommand('para_border_bottom')
o.box = commands.get('para_border_box').active(v.state)
runCommand('para_border_between')

// ---- מסגרת אחת: הקו העליון בראשונה, התחתון באחרונה, ו"בין" באמצע ----
const edge = e => {
  const c = getComputedStyle(e)
  return ['Top', 'Right', 'Bottom', 'Left']
    .map(s => (parseFloat(c['border' + s + 'Width']) ? c['border' + s + 'Style'] : '-'))
    .join(' ')
}
await wait(400)
const editorBlocks = () => [...v.dom.querySelectorAll('p.blk')]
o.editor = editorBlocks().map(edge)
const joined = editorBlocks()
  .slice(0, 2)
  .map(e => e.getBoundingClientRect())
o.touching = Math.abs(joined[0].bottom - joined[1].top) < 0.6
// גם בכל מנועי העימוד
const measure = document.createElement('div'),
  out = document.createElement('div')
measure.style.cssText = out.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(measure, out)
const engine = app.prefs.layoutEngine
const pages = async () => {
  const meta = structuredClone(app.meta)
  meta.settings.printLayout = false
  switchTemplate(meta, 'regular')
  out.replaceChildren()
  const r = await layoutDocument(v.state.doc, meta, measure, out, { reuse: {} })
  for (const p of r.pages) if (p instanceof Element && !out.contains(p)) out.append(p)
  await wait(100)
  return [...out.querySelectorAll('p.blk')]
}
for (const name of ['lines', 'book']) {
  app.prefs.layoutEngine = name
  const blocks = await pages()
  o[name] = blocks.map(edge)
  const [a, b] = blocks.map(e => e.getBoundingClientRect())
  o[name + 'Touching'] = Math.abs(a.bottom - b.top) < 1
}
app.prefs.layoutEngine = engine

// ---- סגנון, עובי וצבע לכל צד ----
select(2)
v.dispatch(
  v.state.tr.setNodeAttribute(pos(2), 'edges', 'top=double,0.75,#aa0000,2|bottom=wave,1,auto,1|right=thick,3,#0000aa,4')
)
await wait(50)
const third = getComputedStyle(editorBlocks()[2])
o.look = [third.borderTopStyle, third.borderTopColor, Math.round(parseFloat(third.borderRightWidth)), third.paddingTop]
// ערך משובש לא מגיע ל־CSS
const { parseEdges, formatEdges } = await import('ky/src/doc/paraborders.js')
o.clean = formatEdges(parseEdges('top=x;y,999,url(a),-4|nowhere=single,1,auto,1|left=dotted,1'))

// ---- שמירה, העתקה ו־Word ----
const saved = JSON.stringify(serializeTab(app.tab, v.state))
const reopened = parseFile(saved)
o.saved = [reopened.doc ? reopened.doc.child(2).attrs.edges === attr(2, 'edges') : null, !!reopened.copyOnly]
o.unusedIsAbsent = !/"edges":null/.test(saved)
const dom = document.createElement('div')
dom.append(DOMSerializer.fromSchema(S).serializeFragment(v.state.doc.content))
const copied = DOMParser.fromSchema(S).parse(dom)
o.copied =
  [0, 2, 3].every(i => copied.child(i).attrs.edges === attr(i, 'edges')) && copied.child(3).attrs.border === 'box'
const bytes = new Uint8Array(await exportDOCX(v.state.doc, app.meta, {}).blob.arrayBuffer())
const xml = new TextDecoder().decode(await zipParts(bytes.buffer)('word/document.xml', true))
o.xml = (xml.match(/<w:pBdr>.*?<\/w:pBdr>/g) || []).slice(1, 3)
const back = await readDocx(bytes.buffer)
o.word = [0, 1, 2].map(i => back.doc.child(i).attrs.edges === attr(i, 'edges'))
o.oldWord = back.doc.child(3).attrs.border

// ---- "בלי גבול" מבטל גם גבול ישן ----
select(3)
runCommand('para_border_none')
o.none = [attr(3, 'border'), attr(3, 'edges')]

// ---- ריווח שורות: ערך אחד בכל פעם ----
v.dispatch(v.state.tr.setNodeMarkup(pos(2), null, { ...v.state.doc.child(2).attrs, lineMin: 30 }))
select(2)
runCommand('ls_1_5')
o.line = [attr(2, 'lineMin'), attr(2, 'lineExact'), attr(2, 'lineHeight'), commands.get('ls_1_5').active(v.state)]
await wait(50)
const shown = getComputedStyle(editorBlocks()[2])
o.lineShown = Math.round((parseFloat(shown.lineHeight) / parseFloat(shown.fontSize)) * 100) / 100
runCommand('ls_style')
o.lineStyle = [attr(2, 'lineMin'), attr(2, 'lineHeight')]
app.prefs.ribbonTab = 'home'
app.emit('ribbon')
await wait(200)
const menuText = async () => {
  document.querySelector('.ribbon [data-k=lh]').click()
  await wait(60)
  const list = [...document.querySelectorAll('.menu .mi')].map(x => x.textContent.trim())
  document.querySelector('.menu').remove()
  return list
}
o.menu = await menuText()
runCommand('space_before')
o.menuAfter = (await menuText()).at(-3)
// כותרת: הריווח נראה גם בה
v.dispatch(v.state.tr.setNodeMarkup(pos(2), S.nodes.heading, { id: newId(), level: 2 }))
select(2)
const h = () => parseFloat(getComputedStyle(v.dom.querySelector('h2')).lineHeight)
const was = h()
runCommand('ls_3')
o.heading = h() > was * 1.5

// ---- בטבלה: הצבע והגבולות הם של התאים ----
const cell = t => S.nodes.table_cell.create(null, P({}, t))
set([P({}, 'לפני'), S.nodes.table.create(null, [S.nodes.table_row.create(null, [cell('א'), cell('ב')])])])
let at = 0
v.state.doc.descendants((n, p) => {
  if (n.isText && n.text === 'ב') at = p
})
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at)))
runCommand('para_shade')
const row = () => v.state.doc.child(1).child(0)
o.cells = [row().child(0).attrs.background, !!row().child(1).attrs.background, row().child(1).firstChild.attrs.shade]
runCommand('para_shade_clear')
o.cellsClear = row().child(1).attrs.background
runCommand('para_border_none')
const lines = v.state.doc.child(1).child(0).lastChild.attrs.edges
o.cellBorders = [v.state.doc.child(1).attrs.borders, lines]
measure.remove()
out.remove()
return o
