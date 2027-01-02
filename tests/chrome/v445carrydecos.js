// הסימונים של טבלאות ושל מקטעים לרוחב אחרי כל שינוי זהים לסימונים שנבנים מחדש לכל המסמך, ומה שלא השתנה עובר כמו שהוא
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { zipSync, strToU8 } = await import('fflate')
const { tableWidthPlugin } = await import('ky/src/editor/tablewidth.js')
const { pageSizes, forgetSizes } = await import('ky/src/ui/pages/pagewrite/pagesizes.js')
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/'
const PAGE = '<w:pgSz w:w="11906" w:h="16838"/>',
  WIDE = '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>',
  p = (text, props = '') => `<w:p><w:pPr>${props}<w:bidi/></w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`,
  cell = text =>
    `<w:tc><w:tcPr><w:tcW w:w="2400" w:type="dxa"/><w:shd w:val="clear" w:fill="DDEEFF"/></w:tcPr>${p(text)}</w:tc>`,
  table = `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="4800" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="2400"/><w:gridCol w:w="2400"/></w:tblGrid>${`<w:tr>${cell('ענן')}${cell('גשם')}</w:tr>`.repeat(3)}</w:tbl>`,
  part = end => p('שלג שלג ברד') + table + p('קשת') + table + p('נחל', end && `<w:sectPr>${end}</w:sectPr>`)
const source = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
  ),
  '_rels/.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/document.xml': strToU8(
    `<w:document xmlns:w="${W}"><w:body>${part(PAGE)}${part(WIDE)}${part(PAGE)}${part(WIDE)}<w:sectPr>${PAGE}</w:sectPr></w:body></w:document>`
  )
})
await F.openFile(new File([source], 'סימונים.docx'))
await settle(700)
const view = app.view,
  list = set =>
    JSON.stringify(
      (set?.find() || []).map(d => [d.from, d.to, d.type.attrs]).sort((a, b) => a[0] - b[0] || a[1] - b[1])
    ),
  tables = state => tableWidthPlugin.getState(state),
  fresh = state => tableWidthPlugin.spec.state.init(null, state)
/** הסימונים שבעורך מול אלה שנבנים מחדש */
const same = () => {
  const { state } = view,
    now = [list(tables(state)), list(pageSizes(state.doc)?.set)]
  forgetSizes()
  return now[0] === list(fresh(state)) && now[1] === list(pageSizes(state.doc)?.set)
}
const out = { counts: [tables(view.state).find().length, pageSizes(view.state.doc)?.set.find().length] }
out.opened = same()

// אות אחת
view.dispatch(view.state.tr.insertText('ש', 1))
out.letter = same()

let seed = 11
const rnd = n => (seed = (seed * 16807) % 2147483647) % n,
  blocks = () => {
    const all = []
    view.state.doc.forEach((node, pos) => all.push({ node, pos }))
    return all
  }
const KINDS = {
  text: tr => tr.insertText('שש', spot()),
  cut: tr => {
    const at = spot(),
      $at = tr.doc.resolve(at)
    return tr.delete(at, Math.min($at.end(), at + 2))
  },
  split: tr => tr.split(spot()),
  attr: tr => {
    const { node, pos } = pick(n => n.isTextblock)
    return tr.setNodeAttribute(pos, 'align', node.attrs.align === 'center' ? null : 'center')
  },
  width: tr => {
    const { node, pos } = pick(n => n.type.name === 'table')
    return tr.setNodeMarkup(pos + 2, null, { ...node.firstChild.firstChild.attrs, colwidth: [40 + rnd(90)] })
  },
  copy: tr => {
    const { node } = pick(n => n.type.name === 'table'),
      { pos } = pick(() => true)
    return tr.insert(pos, node)
  },
  drop: tr => {
    const { node, pos } = pick(n => n.type.name === 'table')
    return tr.delete(pos, pos + node.nodeSize)
  },
  two: tr => tr.insertText('א', 2).insertText('ב', tr.doc.content.size - 2)
}
const pick = test => {
  const all = blocks().filter(b => test(b.node))
  return all[rnd(all.length)]
}
const spot = () => {
  const all = []
  view.state.doc.descendants((n, pos) => void (n.isTextblock && all.push(pos + 1 + rnd(n.content.size + 1))))
  return all[rnd(all.length)]
}
const wrong = {}
for (let i = 0; i < 160; i++) {
  const names = Object.keys(KINDS),
    name = names[i % names.length]
  if (['drop', 'width', 'copy'].includes(name) && !blocks().some(b => b.node.type.name === 'table')) continue
  view.dispatch(KINDS[name](view.state.tr))
  if (!same()) wrong[name] = (wrong[name] || 0) + 1
  // בלי forgetSizes שבבדיקה הסימונים נישאים ממסמך למסמך
  view.dispatch(view.state.tr.insertText('ת', spot()))
  view.dispatch(view.state.tr.insertText('ת', spot()))
  if (!same()) wrong.typing = (wrong.typing || 0) + 1
}
out.wrong = wrong
const { runCommand } = await import('ky/src/commands.js')
for (let i = 0; i < 12; i++) runCommand('undo')
out.undone = same()
for (const tab of app.tabs) tab.dirty = false
return out
