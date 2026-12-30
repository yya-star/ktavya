// כפתור הגבולות לפסקה (כמו ב־Word): הפקודה קובעת צד ב־edges (doc/paraborders.js), מסומנת כפעילה, נכנסת ל־w:pBdr בייצוא וחוזרת בקריאה
const { app } = await import('ky/src/ctx.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const ex = example('writing')
addTab(makeTab(ex.doc, ex.meta))
await wait(600)
const v = app.view
let pos = null
v.state.doc.descendants((n, p) => {
  if (pos == null && n.type.name === 'paragraph' && n.textContent.length > 10) pos = p + 2
  return pos == null
})
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos)))
const sides = attrs =>
  (attrs.edges || '')
    .split('|')
    .map(x => x.split('=')[0])
    .join() || null
const border = () => sides(v.state.selection.$from.parent.attrs)
const o = {}
runCommand('para_border_bottom')
o.bottom = border()
o.active = commands.get('para_border_bottom').active(v.state)
const bytes = new Uint8Array(await exportDOCX(v.state.doc, app.meta, {}).blob.arrayBuffer())
const xml = new TextDecoder().decode(await zipParts(bytes.buffer)('word/document.xml', true))
o.pBdr = /<w:pBdr><w:bottom /.test(xml)
const back = await readDocx(bytes.buffer)
o.readBack = []
back.doc.descendants(n => {
  if (n.attrs?.edges) o.readBack.push(sides(n.attrs))
})
runCommand('para_border_none')
o.none = border()
// בסרגל: תפריט "גבולות" בקבוצת "פסקה" בלשונית "בית"
app.prefs.ribbonTab = 'home'
app.emit('ribbon')
await wait(300)
o.menu = (
  document.querySelector('[data-g="h_para"] [data-menu-items*="para_border_box"]')?.dataset.menuItems || ''
).split(' ')
return o
