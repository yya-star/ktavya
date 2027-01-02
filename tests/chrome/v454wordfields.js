// שדות בתוך הטקסט, הסרת כותרות ומספר העמוד במסמך Word פתוח: נכתב מה ש־Word כותב, ושאר הקובץ נשאר
const { zipSync, strToU8 } = await import('fflate')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { runCommand } = await import('ky/src/commands.js')
const { wordCommandLimit } = await import('ky/src/commands/availability.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/'
const run = t => `<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`
const p = (...runs) => `<w:p><w:pPr><w:bidi/></w:pPr>${runs.join('')}</w:p>`
const number = before =>
  `<w:p><w:pPr><w:pStyle w:val="a"/><w:jc w:val="center"/></w:pPr>${run(before)}<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>PAGE \\* MERGEFORMAT</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>7</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`
const PARTS = {
  header1: `<w:hdr xmlns:w="${W}">${p(run('ענן שלג'))}</w:hdr>`,
  footer1: `<w:ftr xmlns:w="${W}">${p(run('ברד'))}<w:sdt><w:sdtPr><w:docPartObj><w:docPartGallery w:val="Page Numbers (Bottom of Page)"/></w:docPartObj></w:sdtPr><w:sdtContent>${number('- ')}</w:sdtContent></w:sdt></w:ftr>`,
  footer2: `<w:ftr xmlns:w="${W}">${number('עמוד ')}</w:ftr>`
}
const ref = (kind, n, id) => `<w:${kind}Reference w:type="default" r:id="${id}"/>`
const BODY =
  p(run('ענן שלג ברד')) +
  `<w:p><w:pPr><w:bidi/><w:sectPr>${ref('header', 1, 'rId1')}${ref('footer', 1, 'rId2')}<w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:pPr>${run('גשם')}</w:p>` +
  p(run('רוח ערפל'))
const LAST = `<w:sectPr>${ref('footer', 2, 'rId3')}<w:pgSz w:w="11906" w:h="16838"/></w:sectPr>`
const file = (author, heads = true, more = {}) =>
  zipSync({
    '[Content_Types].xml': strToU8(
      `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${
        heads
          ? Object.keys(PARTS)
              .map(
                n =>
                  `<Override PartName="/word/${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${n.slice(0, 6)}+xml"/>`
              )
              .join('')
          : ''
      }</Types>`
    ),
    '_rels/.rels': strToU8(
      `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`
    ),
    'docProps/core.xml': strToU8(
      `<cp:coreProperties xmlns:cp="${PACKAGE}metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>${author}</dc:creator></cp:coreProperties>`
    ),
    'word/document.xml': strToU8(
      `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body>${heads ? BODY + LAST : p(run('ענן'))}</w:body></w:document>`
    ),
    ...(heads
      ? {
          'word/_rels/document.xml.rels': strToU8(
            `<Relationships xmlns="${PACKAGE}relationships">${Object.keys(PARTS)
              .sort((a, b) => (a < b ? 1 : -1))
              .map(
                n =>
                  `<Relationship Id="rId${{ header1: 1, footer1: 2, footer2: 3 }[n]}" Type="${OFFICE}/${n.slice(0, 6)}" Target="${n}.xml"/>`
              )
              .join('')}</Relationships>`
          ),
          ...Object.fromEntries(Object.entries(PARTS).map(([n, xml]) => [`word/${n}.xml`, strToU8(xml)]))
        }
      : {}),
    ...more
  })
const open = async (author = 'אלמוני', heads = true) => {
  await F.openFile(new File([file(author, heads)], 'שדות.docx'))
  await wait(300)
}
const saved = async () => {
  const read = zipParts((await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes.slice().buffer),
    /** @type {Record<string, string>} */
    parts = {}
  for (const name of read.names())
    if (/^word\/(document|header|footer)[^/]*\.xml$/.test(name))
      parts[name.slice(5, -4)] = new TextDecoder().decode(await read(name, true))
  return parts
}
const at = (index, offset = 0) => {
  let pos = 1 + offset
  for (let i = 0; i < index; i++) pos += app.view.state.doc.child(i).nodeSize
  app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, pos)))
}
/** מה השתנה בכותרות, בלי ההצהרות */
const changed = parts =>
  Object.fromEntries(
    Object.entries(parts)
      .filter(([n, xml]) => n !== 'document' && xml !== PARTS[n])
      .map(([n, xml]) => [n, xml.replace(/<\?xml[^>]*\?>/, '').replace(/ xmlns:\w+="[^"]*"/g, '')])
  )
const out = {}
const HEADS = ['header_remove', 'footer_remove', 'pagenum_top', 'pagenum_bottom', 'pagenum_remove']
const FIELDS = ['page_field', 'page_of_field', 'field_author', 'field_file', 'field_date']
await open()
out.allowed = [...HEADS, ...FIELDS].map(id => wordCommandLimit(id, app)).join('')
out.untouched = [Object.keys(changed(await saved())).length, (await saved()).document.includes(BODY + LAST)]

out.fields = {}
for (const id of FIELDS) {
  await open()
  at(0, 4)
  const before = app.view.state.doc
  runCommand(id)
  const xml = (await saved()).document,
    first = xml.slice(xml.indexOf('<w:body>') + 8, xml.indexOf('</w:p>') + 6)
  undo(app.view.state, app.view.dispatch)
  out.fields[id] = [
    first.replace(/<w:t[^>]*>([^<]*\d{4})<\/w:t>/, '<w:t>תאריך</w:t>'),
    xml.endsWith(BODY.slice(BODY.indexOf('</w:p>') + 6) + LAST + '</w:body></w:document>'),
    app.view.state.doc.eq(before)
  ]
}
// בלי מחבר בקובץ השדה היה נעלם ב־Word
await open('')
runCommand('field_author')
out.noAuthor = (await saved()).document.includes('AUTHOR')

out.heads = {}
for (const [index, where] of [
  [0, 'first'],
  [2, 'last']
])
  for (const id of HEADS) {
    await open()
    at(index)
    runCommand(id)
    await wait(300)
    const parts = await saved()
    undo(app.view.state, app.view.dispatch)
    out.heads[where + ' ' + id] = [
      changed(parts),
      parts.document.includes(BODY + LAST),
      Object.keys(changed(await saved())).length
    ]
  }
// מספר שהוא הפסקה היחידה בתא או בתיבת טקסט, או שבא אחרי טבלה: המבנה שנשאר חוקי ל־Word
const { withNumber, withoutNumber } = await import('ky/src/word/wordmode/pageNumbers.js')
const cell = inside => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>${inside}</w:tc>`,
  table = (...cells) => `<w:tbl><w:tblPr/><w:tblGrid/><w:tr>${cells.map(cell).join('')}</w:tr></w:tbl>`,
  gallery = inside =>
    `<w:sdt><w:sdtPr><w:docPartObj><w:docPartGallery w:val="Page Numbers (Bottom of Page)"/></w:docPartObj></w:sdtPr><w:sdtContent>${inside}</w:sdtContent></w:sdt>`,
  textBox = inside => `<w:p><w:r><w:pict><w:txbxContent>${inside}</w:txbxContent></w:pict></w:r></w:p>`
const FOOTERS = {
  cell: table(p(run('ענן')), number(''), p(run('שלג'))) + p(),
  cellGallery: table(p(run('ענן')), gallery(number(''))) + p(),
  // פקד שעוטף תא שלם נשאר סביבו
  cellInControl:
    `<w:tbl><w:tblPr/><w:tblGrid/><w:tr><w:sdt><w:sdtContent>${cell(number(''))}</w:sdtContent></w:sdt></w:tr></w:tbl>` +
    p(),
  twiceWrapped: p(run('ענן')) + gallery(gallery(number(''))),
  nested: table(table(p(run('ענן'))) + number('')) + p(),
  textBox: textBox(number('')),
  afterTable: table(p(run('ענן'))) + number(''),
  galleryAfterTable: table(p(run('ענן'))) + gallery(number('')),
  twoAfterTable: table(p(run('ענן'))) + number('') + number(''),
  alone: number('')
}
/** כל תא, תיבת טקסט וכותרת נגמרים בפסקה */
const legal = xml => {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  return (
    ['tc', 'txbxContent', 'ftr']
      .flatMap(n => [...doc.getElementsByTagNameNS(W, n)])
      .every(el => el.lastElementChild?.localName === 'p') &&
    [...doc.getElementsByTagNameNS(W, 'sdtContent')].every(el => el.children.length) &&
    [...doc.getElementsByTagNameNS(W, 'tr')].every(el => ![...el.children].some(c => c.localName === 'p'))
  )
}
out.structure = Object.fromEntries(
  Object.entries(FOOTERS).map(([name, inside]) => {
    const xml = `<w:ftr xmlns:w="${W}">${inside}</w:ftr>`,
      without = withoutNumber(xml),
      moved = withNumber(xml, 'footer')
    return [
      name,
      [
        legal(without),
        /PAGE/.test(without),
        legal(moved),
        moved.match(/PAGE/g).length,
        legal(withNumber(xml, 'header'))
      ]
    ]
  })
)
// כותרת ממוספרת לפי הסגנון שלה: בלי מספר, ושוב עם מספר
const title = `<w:p><w:pPr><w:pStyle w:val="1"/><w:bidi/></w:pPr>${run('ענן')}</w:p>`
await F.openFile(
  new File(
    [
      file('', false, {
        '[Content_Types].xml': strToU8(
          `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${['document.main', 'styles', 'numbering'].map(n => `<Override PartName="/word/${n.split('.')[0]}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${n}+xml"/>`).join('')}</Types>`
        ),
        'word/_rels/document.xml.rels': strToU8(
          `<Relationships xmlns="${PACKAGE}relationships">${['styles', 'numbering'].map((n, i) => `<Relationship Id="rId${i + 1}" Type="${OFFICE}/${n}" Target="${n}.xml"/>`).join('')}</Relationships>`
        ),
        'word/styles.xml': strToU8(
          `<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:default="1" w:styleId="a"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="1"><w:name w:val="heading 1"/><w:basedOn w:val="a"/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr><w:outlineLvl w:val="0"/></w:pPr></w:style></w:styles>`
        ),
        'word/numbering.xml': strToU8(
          `<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:pStyle w:val="1"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`
        ),
        'word/document.xml': strToU8(
          `<w:document xmlns:w="${W}"><w:body>${title}${title}<w:sectPr/></w:body></w:document>`
        )
      })
    ],
    'מספור.docx'
  )
)
await wait(300)
at(0)
const body = async () => (await saved()).document.replace(/^[\s\S]*<w:body>|<w:sectPr[\s\S]*$/g, '')
out.heading = [(await body()) === title + title]
runCommand('heading_nonum')
out.heading.push(await body())
runCommand('heading_nonum')
out.heading.push((await body()) === title + title)

// הסיבה לחסימה, ולא הודעה כללית
out.why = ['tpl_mb', 'cols_2', 'field_title', 'export_docx'].map(id => wordCommandLimit(id, app))
// מספר שנוסף מחליף את הקודם שעומד לבדו, ומסמך בלי כותרות מקבל כותרת חדשה
await open('אלמוני', false)
runCommand('pagenum_bottom')
await wait(300)
const made = await saved()
out.fresh = [changed(made), /<w:footerReference [^>]*w:type="default"/.test(made.document)]
return out
