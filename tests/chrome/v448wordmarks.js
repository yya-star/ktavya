// סימון שנוסף לפסקה מהקובץ: הערכים המסומנים שכבר היו בה, גם בשדה שמפוצל לכמה קטעים, נשארים בקובץ שנשמר
const { zipSync, strToU8 } = await import('fflate')
const { TextSelection } = await import('prosemirror-state')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { markHere } = await import('ky/src/editor/indexmarks.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/'
const run = inner => `<w:r>${inner}</w:r>`,
  text = t => run(`<w:t xml:space="preserve">${t}</w:t>`),
  char = type => run(`<w:fldChar w:fldCharType="${type}"/>`),
  mark = (...codes) =>
    char('begin') +
    codes.map(c => run(`<w:instrText xml:space="preserve">${c}</w:instrText>`)).join('') +
    char('end')
const BODY =
  `<w:p>${text('ענן ')}${mark(' XE "ענן" ')}${text('גשם ')}${mark(' XE "', 'גשם', '" \\b ')}${text('שלג')}</w:p>` +
  `<w:p>${text('נחל ')}${mark(' XE "נחל" ')}${text('ים')}</w:p>`
const FILE = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
  ),
  '_rels/.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/document.xml': strToU8(`<w:document xmlns:w="${W}"><w:body>${BODY}<w:sectPr/></w:body></w:document>`)
})
/** הקודים של השדות בכל פסקה בקובץ שנשמר */
const codes = async () => {
  const { bytes } = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg),
    xml = new TextDecoder().decode(await zipParts(bytes.slice().buffer)('word/document.xml', true)),
    root = new DOMParser().parseFromString(xml, 'application/xml')
  return [...root.getElementsByTagName('w:p')].map(p =>
    [...p.getElementsByTagName('w:instrText')]
      .map(i => i.textContent)
      .join('')
      .replace(/\s+/g, ' ')
      .trim()
  )
}
await F.openFile(new File([FILE], 'סימונים.docx'))
await new Promise(r => setTimeout(r, 400))
const before = await codes()
let end = 0
app.view.state.doc.descendants((n, pos) => {
  if (n.isText && n.text.includes('שלג')) end = pos + n.nodeSize
})
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, end)))
markHere({ term: 'שלג', sub: '', see: null, bold: false, italic: false })
return { before, after: await codes() }
