// צבעי ערכה, גופני ערכה וריווח פסקאות במסמך Word פתוח: נכתבים במקום אחד בקובץ, וכל השאר נשאר; התצוגה הולכת אחריהם; ביטול
// מחזיר את הקובץ כמו שהיה
const { zipSync, strToU8 } = await import('fflate')
const { TextSelection } = await import('prosemirror-state')
const { DOMParser: FromDOM, DOMSerializer } = await import('prosemirror-model')
const { undo } = await import('prosemirror-history')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { runCommand } = await import('ky/src/commands.js')
const { useFonts } = await import('ky/src/commands/design.js')
const { wordCommandLimit } = await import('ky/src/commands/availability.js')
const { PALETTES, PARA_SPACINGS } = await import('ky/src/doc/theme.js')
const { colorOf } = await import('ky/src/word/wordmode/docLook.js')
const { convertContent } = await import('ky/src/word/wordlayout/convert.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  A = 'http://schemas.openxmlformats.org/drawingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/'
const run = (t, props = '') => `<w:r><w:rPr>${props}<w:rtl/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`
const p = (style, ...runs) =>
  `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}<w:bidi/></w:pPr>${runs.join('')}</w:p>`
const cell = (t, shade = '') => `<w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/>${shade}</w:tcPr>${p('', run(t))}</w:tc>`
const INK = '<w:color w:val="2F5496" w:themeColor="accent1" w:themeShade="BF"/>',
  MAJOR = '<w:rFonts w:asciiTheme="majorBidi" w:hAnsiTheme="majorBidi" w:cstheme="majorBidi"/>'
const BODY = [
  p('Head', run('כותרת ענן')),
  p('', run('שלג '), run('ברד ', INK), run('רוח ', MAJOR), run('גשם', '<w:color w:val="2F5496"/>')),
  p('Own', run('ערפל סערה')),
  `<w:tbl><w:tblPr><w:tblStyle w:val="Grid"/><w:bidiVisual/><w:tblW w:w="0" w:type="auto"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid><w:gridCol w:w="2000"/><w:gridCol w:w="2000"/></w:tblGrid><w:tr>${cell('טל')}${cell('כפור', '<w:tcBorders><w:top w:val="single" w:sz="12" w:space="0" w:color="4472C4" w:themeColor="accent1"/><w:bottom w:val="single" w:sz="12" w:space="0" w:color="ED7D31"/></w:tcBorders>')}</w:tr><w:tr>${cell('ברק', '<w:shd w:val="clear" w:color="auto" w:fill="D9E2F3" w:themeFill="accent1" w:themeFillTint="33"/>')}${cell('רעם', '<w:shd w:val="clear" w:color="auto" w:fill="D9E2F3"/>')}</w:tr></w:tbl>`,
  p('', run('סוף'))
].join('')
const rPr = x => `<w:rPr>${x}</w:rPr>`
const STYLES = `<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault>${rPr('<w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi" w:cstheme="minorBidi"/><w:sz w:val="22"/><w:szCs w:val="22"/>')}</w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:bidi/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Head"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="240" w:after="0"/><w:outlineLvl w:val="0"/></w:pPr>${rPr(MAJOR + INK + '<w:sz w:val="32"/><w:szCs w:val="32"/>')}</w:style><w:style w:type="paragraph" w:styleId="Own"><w:name w:val="Own"/><w:pPr><w:spacing w:after="100" w:line="240" w:lineRule="auto"/></w:pPr>${rPr('<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>')}</w:style><w:style w:type="table" w:styleId="Grid"><w:name w:val="Grid"/><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(x => `<w:${x} w:val="single" w:sz="8" w:space="0" w:color="ED7D31" w:themeColor="accent2"/>`).join('')}</w:tblBorders></w:tblPr><w:tblStylePr w:type="firstRow">${rPr('<w:b/><w:bCs/><w:color w:val="FFFFFF" w:themeColor="background1"/>')}<w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="4472C4" w:themeFill="accent1"/></w:tcPr></w:tblStylePr></w:style></w:styles>`
const clr = (name, hex) => `<a:${name}><a:srgbClr val="${hex}"/></a:${name}>`,
  fonts = (kind, latin, cs) =>
    `<a:${kind}Font><a:latin typeface="${latin}" panose="020F0502020204030204"/><a:ea typeface=""/><a:cs typeface=""/><a:font script="Hebr" typeface="${cs}"/></a:${kind}Font>`
const THEME = `<a:theme xmlns:a="${A}" name="Office Theme"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>${clr('dk2', '44546A')}${clr('lt2', 'E7E6E6')}${clr('accent1', '4472C4')}${clr('accent2', 'ED7D31')}${clr('accent3', 'A5A5A5')}${clr('accent4', 'FFC000')}${clr('accent5', '5B9BD5')}${clr('accent6', '70AD47')}${clr('hlink', '0563C1')}${clr('folHlink', '954F72')}</a:clrScheme><a:fontScheme name="Office">${fonts('major', 'Calibri Light', 'Times New Roman')}${fonts('minor', 'Calibri', 'Arial')}</a:fontScheme><a:fmtScheme name="Office"/></a:themeElements></a:theme>`
const HEADER = `<w:hdr xmlns:w="${W}">${p('', run('קרח', INK))}</w:hdr>`
const TYPE = 'application/vnd.openxmlformats-officedocument.'
const part = (name, type) => `<Override PartName="/word/${name}.xml" ContentType="${TYPE}${type}+xml"/>`
const build = ({ styles = STYLES, theme = THEME, body = BODY, notes = '' } = {}) =>
  zipSync({
    '[Content_Types].xml': strToU8(
      `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part('document', 'wordprocessingml.document.main')}${part('styles', 'wordprocessingml.styles')}${part('header1', 'wordprocessingml.header')}${part('theme/theme1', 'theme')}${notes && part('footnotes', 'wordprocessingml.footnotes')}</Types>`
    ),
    '_rels/.rels': strToU8(
      `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
    ),
    'word/_rels/document.xml.rels': strToU8(
      `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${OFFICE}/theme" Target="theme/theme1.xml"/><Relationship Id="rId3" Type="${OFFICE}/header" Target="header1.xml"/>${notes && `<Relationship Id="rId4" Type="${OFFICE}/footnotes" Target="footnotes.xml"/>`}</Relationships>`
    ),
    'word/styles.xml': strToU8(styles),
    ...(theme ? { 'word/theme/theme1.xml': strToU8(theme) } : {}),
    'word/header1.xml': strToU8(HEADER),
    ...(notes ? { 'word/footnotes.xml': strToU8(`<w:footnotes xmlns:w="${W}">${notes}</w:footnotes>`) } : {}),
    'word/document.xml': strToU8(
      `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body>${body}<w:sectPr><w:headerReference w:type="default" r:id="rId3"/></w:sectPr></w:body></w:document>`
    )
  })
const file = build()
const open = async (bytes = file) => {
  await F.openFile(new File([bytes], 'ערכה.docx'))
  await wait(300)
}
const bytesNow = async () => (await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes
const partsOf = async bytes => {
  const read = zipParts(bytes.slice().buffer),
    out = {}
  for (const name of read.names()) out[name] = new TextDecoder().decode(await read(name, true))
  return out
}
let first
/** מה השתנה בקובץ מאז הפתיחה: בכל חלק – התגיות שהשתנו */
const diff = async () => {
  const now = await partsOf(await bytesNow()),
    out = {}
  for (const name of new Set([...Object.keys(first), ...Object.keys(now)])) {
    if (first[name] === now[name]) continue
    const [a, b] = [first[name], now[name]].map(x => (x || '').match(/<[^>]*>[^<]*/g) || [])
    out[name] =
      a.length === b.length
        ? [...new Set(b.flatMap((t, i) => (t === a[i] ? [] : [a[i] + ' → ' + t])))]
        : { before: a.length, after: b.length }
  }
  return out
}
const shown = () => {
  const { doc } = app.view.state,
    text = doc.child(1),
    table = doc.child(3),
    st = id => app.meta.styles.para['w' + id]
  return {
    head: [st('Head').color, st('Head').font, st('Head').spaceBefore, st('Head').spaceAfter, st('Head').lh].join(),
    normal: [st('Normal').font, st('Normal').spaceAfter, st('Normal').lh].join(),
    own: [st('Own').font, st('Own').spaceAfter, st('Own').lh].join(),
    runs: text.children.map(n => n.marks.map(m => m.attrs.color || m.attrs.family).join()),
    tableHead: [table.attrs.face?.areas.firstRow.fill, table.attrs.face?.areas.firstRow.ink].join(),
    lines: [table.child(0), table.child(1)].flatMap(r =>
      r.children.map(c =>
        Object.values(c.attrs.edges || {})
          .map(x => x.split(' ')[2])
          .join()
      )
    ),
    cells: table.child(1).children.map(c => c.attrs.background),
    screen: getComputedStyle(app.view.dom.querySelector('[data-color-ref]')).color
  }
}
const use = async act => {
  await act()
  await wait(250)
}
const back = async () => {
  undo(app.view.state, app.view.dispatch)
  await wait(50)
  return { file: !Object.keys(await diff()).length, shown: JSON.stringify(shown()) === was }
}
const out = {}

await open()
first = await partsOf(file)
let was = JSON.stringify(shown())
out.untouched = await diff()
out.shown = shown()
out.open = [
  ...PALETTES.map(x => 'theme_color_' + x.id),
  ...PARA_SPACINGS.map(x => 'doc_spacing_' + x[0]),
  'theme_fonts',
  'doc_spacing_reset'
].filter(id => wordCommandLimit(id, app))

// כל פקודה: מה נכתב, מה מוצג, וביטול
for (const { id } of PALETTES) {
  await use(() => runCommand('theme_color_' + id))
  out['colors ' + id] = { file: await diff(), shown: shown(), undo: await back() }
}
for (const [id] of PARA_SPACINGS) {
  await use(() => runCommand('doc_spacing_' + id))
  out['spacing ' + id] = { file: await diff(), shown: [shown().head, shown().normal, shown().own], undo: await back() }
}
await use(() => useFonts('David Libre', 'Frank Ruhl Libre'))
out.fonts = { file: await diff(), shown: shown(), undo: await back() }

// שלושתן יחד, והקובץ שנשמר נפתח באותו מראה
await use(() => runCommand('theme_color_wine'))
await use(() => runCommand('doc_spacing_open'))
await use(() => useFonts('David Libre', 'Frank Ruhl Libre'))
const together = JSON.stringify(shown()),
  saved = await bytesNow()
out.parts = Object.keys(await diff())
await use(() => runCommand('doc_spacing_reset'))
out.spacingBack = shown().normal
undo(app.view.state, app.view.dispatch)

// פסקה שנערכה אחרי ההחלפה ממשיכה ללכת לפי הערכה, וגם סגנון שנערך
app.view.dispatch(app.view.state.tr.insertText('טיפה ', app.view.state.doc.child(0).nodeSize + 1))
app.meta.styles.para.wHead.size = 20
app.meta.styles.para.wHead.wordDirty = true
const edited = await partsOf(await bytesNow())
out.edited = /<w:p>(?:(?!<\/w:p>).)*טיפה.*?<\/w:p>/.exec(edited['word/document.xml'])[0]
out.editedStyle = /<w:style [^>]*"Head".*?<\/w:style>/.exec(edited['word/styles.xml'])[0]

// ריצה חדשה בצבע ובגופן של הערכה נכתבת עם ההפניה, וסימן שלא תואם לערכה הזאת נכתב בלעדיה
await open()
const { schema } = app.view.state
const marked = (...marks) =>
  app.view.state.tr.insert(
    app.view.state.doc.content.size,
    schema.node('paragraph', { id: 'new' + marks[0].attrs.color?.slice(1) }, schema.text('אגל', marks))
  )
app.view.dispatch(
  marked(
    schema.marks.color.create({ color: '#2f5496', ref: 'accent1//BF' }),
    schema.marks.font.create({ family: 'Times New Roman', ref: 'majorBidi' })
  )
)
app.view.dispatch(
  marked(
    schema.marks.color.create({ color: '#aa0000', ref: 'accent1//BF' }),
    schema.marks.font.create({ family: 'David', ref: 'majorBidi' })
  )
)
out.written = (await partsOf(await bytesNow()))['word/document.xml'].match(/<w:r>(?:(?!<\/w:r>).)*אגל<\/w:t><\/w:r>/g)
const box = document.createElement('div')
box.append(DOMSerializer.fromSchema(schema).serializeFragment(app.view.state.doc.child(1).content))
out.clipboard = []
FromDOM.fromSchema(schema)
  .parseSlice(box)
  .content.descendants(n => {
    if (n.isText && n.marks.length) out.clipboard.push(n.marks.map(m => JSON.stringify(m.attrs)).join())
  })

await open(saved)
out.reopened = JSON.stringify(shown()) === together
out.reopenedShown = shown()

// הערה שיש בה גופן של הערכה: ההחלפה אינה עריכה שלה, והגופן שבא מהקובץ לא עובר לחיבור רושם
const noted = build({
  body: `<w:p><w:pPr><w:bidi/></w:pPr>${run('נחל')}<w:r><w:footnoteReference w:id="1"/></w:r></w:p>`,
  notes: `<w:footnote w:id="1">${p('', '<w:r><w:footnoteRef/></w:r>', run(' אבן ', MAJOR), run('חול', '<w:rFonts w:ascii="David" w:hAnsi="David" w:cs="David"/>'))}</w:footnote>`
})
await open(noted)
first = await partsOf(noted)
const fontsOfNote = doc => {
  const list = []
  doc.descendants(n => {
    if (n.type.name === 'note')
      n.forEach(c => list.push([c.text, ...c.marks.map(m => m.attrs.family || m.type.name)].join()))
  })
  return list
}
await use(() => useFonts('David Libre', 'Frank Ruhl Libre'))
const pkg = app.tab.wordPkg
out.note = {
  shown: fontsOfNote(app.view.state.doc),
  file: Object.keys(await diff()),
  converted: fontsOfNote(convertContent(app.view.state.doc, pkg.objects, undefined, false, pkg.notes))
}

// קובץ בלי ערכה, וקובץ שאין בו ברירות מחדל לפסקאות
await open(build({ theme: '' }))
await use(() => runCommand('theme_color_blue'))
out.noTheme = [[...document.querySelectorAll('.toast')].at(-1)?.textContent || '', app.meta.word.look || null]
for (const [name, styles] of [
  ['empty', STYLES.replace(/<w:pPrDefault>.*?<\/w:pPrDefault>/, '<w:pPrDefault/>')],
  ['none', STYLES.replace(/<w:docDefaults>.*?<\/w:docDefaults>/, '')],
  [
    'more',
    STYLES.replace('<w:spacing w:after="160"', '<w:keepNext/><w:spacing w:before="40" w:after="160"').replace(
      '</w:pPr></w:pPrDefault>',
      '<w:jc w:val="both"/></w:pPr></w:pPrDefault>'
    )
  ]
]) {
  const made = build({ styles })
  await open(made)
  first = await partsOf(made)
  was = JSON.stringify(shown())
  await use(() => runCommand('doc_spacing_double'))
  out['defaults ' + name] = [
    /<w:docDefaults>.*?<\/w:docDefaults>/
      .exec((await partsOf(await bytesNow()))['word/styles.xml'])[0]
      .replace(/<w:rPrDefault>.*?<\/w:rPrDefault>/, ''),
    shown().normal,
    await back()
  ]
}
// בהפרש של עד 2 בערוץ מהצבע ש־Word עצמו רושם ליד ההפניה: 2F5496 1F3763 8EAADB B4C6E7 D9E2F3 C45911 8496B0
const OFFICE_SLOTS = { accent1: '4472C4', accent2: 'ED7D31', dk2: '44546A' }
out.math = ['accent1//BF', 'accent1//7F', 'accent1/99/', 'accent1/66/', 'accent1/33/', 'accent2//BF', 'text2/99/'].map(
  ref => colorOf(ref, OFFICE_SLOTS)
)
return out
