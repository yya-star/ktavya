// תמונה שעומדת לבדה בפסקה של מסמך Word: הצד שלה נקבע בפסקה, בסגנון או בברירות המחדל של הקובץ, ובלי אלה היא בתחילת השורה
// לפי הכיוון. פתיחה ושמירה לא משנות את הקובץ, ויישור שנבחר נכתב נכון גם כשהכיוון בא מהסגנון
const { zipSync, strToU8 } = await import('fflate')
const { NodeSelection } = await import('prosemirror-state')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { runCommand } = await import('ky/src/commands.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/',
  DRAW = 'http://schemas.openxmlformats.org/drawingml/2006/',
  WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
const canvas = Object.assign(document.createElement('canvas'), { width: 60, height: 40 })
canvas.getContext('2d').fillRect(0, 0, 60, 40)
const png = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), c => c.charCodeAt(0))

const picture = id =>
  `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1143000" cy="762000"/><wp:docPr id="${id}" name="ציור ${id}"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="${DRAW}picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="א"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId5"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1143000" cy="762000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
const PROPS = {
  hebrew: '<w:bidi/>',
  english: '',
  both: '<w:bidi/><w:jc w:val="both"/>',
  written: '<w:bidi/><w:jc w:val="end"/>',
  centerStyle: '<w:pStyle w:val="Center"/>',
  backFromStyle: '<w:pStyle w:val="Center"/><w:jc w:val="left"/>',
  hebrewStyle: '<w:pStyle w:val="Hebrew"/>',
  basedOn: '<w:pStyle w:val="Child"/>',
  hebrewStyleWritten: '<w:pStyle w:val="Hebrew"/><w:jc w:val="right"/>'
}
const style = (id, props) =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${id}"/>${id === 'Child' ? '<w:basedOn w:val="Hebrew"/>' : ''}<w:pPr>${props}</w:pPr></w:style>`
const text = '<w:p><w:pPr><w:bidi/></w:pPr><w:r><w:rPr><w:rtl/></w:rPr><w:t>ענן שלג</w:t></w:r></w:p>'
const BODY =
  text +
  Object.values(PROPS)
    .map((props, i) => `<w:p>${props && `<w:pPr>${props}</w:pPr>`}${picture(i + 1)}</w:p>${text}`)
    .join('')
const make = defaults =>
  zipSync({
    '[Content_Types].xml': strToU8(
      `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="${WORD}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${WORD}styles+xml"/></Types>`
    ),
    '_rels/.rels': strToU8(
      `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
    ),
    'word/_rels/document.xml.rels': strToU8(
      `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/styles" Target="styles.xml"/><Relationship Id="rId5" Type="${OFFICE}/image" Target="media/a.png"/></Relationships>`
    ),
    'word/media/a.png': png,
    'word/styles.xml': strToU8(
      `<w:styles xmlns:w="${W}"><w:docDefaults><w:pPrDefault><w:pPr>${defaults}</w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${style('Center', '<w:jc w:val="center"/>')}${style('Hebrew', '<w:bidi/>')}${style('Child', '<w:spacing w:after="120"/>')}</w:styles>`
    ),
    'word/document.xml': strToU8(
      `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}" xmlns:wp="${DRAW}wordprocessingDrawing" xmlns:a="${DRAW}main" xmlns:pic="${DRAW}picture"><w:body>${BODY}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`
    )
  })
const saved = async () => {
  const read = zipParts((await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes.slice().buffer),
    xml = new TextDecoder().decode(await read('word/document.xml', true))
  return xml.slice(xml.indexOf('<w:body>') + 8, xml.lastIndexOf('<w:sectPr'))
}
const pictures = () => {
  const found = []
  app.view.state.doc.descendants((node, pos) => {
    if (node.type.name === 'image') found.push({ node, pos })
  })
  return found
}
const names = Object.keys(PROPS),
  out = {}
for (const [name, defaults] of [
  ['plain', ''],
  ['centered', '<w:jc w:val="center"/>'],
  ['hebrew', '<w:bidi/>']
]) {
  await F.openFile(new File([make(defaults)], name + '.docx'))
  await wait(500)
  out[name] = { untouched: (await saved()) === BODY }
  pictures().forEach(({ node }, i) => (out[name][names[i]] = node.attrs.align))
}
// היישור שנבחר: מה שנכתב בפסקה, ומה שנקרא ממנה. ברירת המחדל של הקובץ הפתוח היא מימין לשמאל
for (const [name, side] of [
  ['english', 'right'],
  ['hebrewStyle', 'left'],
  ['centerStyle', 'left'],
  ['hebrew', 'center']
]) {
  const { state } = app.view
  app.view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, pictures()[names.indexOf(name)].pos)))
  await runCommand('image_align_' + side)
  await wait(30)
}
const written = [...(await saved()).matchAll(/<w:p(?: [^>]*)?>(?:(?!<\/w:p>).)*<w:drawing>/g)].map(
  ([p]) => /<w:jc [^>]*>/.exec(p)?.[0]
)
out.chosen = Object.fromEntries(names.map((name, i) => [name, written[i] || '']))
const again = (await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes
const shown = pictures().map(x => x.node.attrs.align)
await F.openFile(new File([again], 'שוב.docx'))
await wait(500)
out.sameAgain = JSON.stringify(shown) === JSON.stringify(pictures().map(x => x.node.attrs.align))
return out
