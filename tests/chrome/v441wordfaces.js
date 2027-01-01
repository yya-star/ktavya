// מסמך Word עם סגנון טבלה שבא איתו: הצבעים, ההדגשה והקווים של הכותרת, הפסים ועמודת הקצה מוצגים, גם בשורה שנוספה. הקובץ ממשיך
// להפנות לסגנון שלו: אפשרות שכובתה משנה רק את tblLook, והניקוי מסיר את הסגנון. טבלה שלא נגעו בה נכתבת כמו שהייתה.
const { app } = await import('ky/src/ctx.js')
const { openWord } = await import('ky/src/io/fileops.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { convertWord } = await import('ky/src/io/fileops/open.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { TextSelection } = await import('prosemirror-state')
const { zipSync, strToU8 } = await import('fflate')
const o = {},
  settle = ms => new Promise(r => setTimeout(r, ms)),
  view = () => app.view,
  text = bytes => new TextDecoder().decode(bytes)

const src = Uint8Array.from(atob(window.FIXW['tables.docx']), c => c.charCodeAt(0)),
  read = zipParts(src.slice().buffer),
  files = {}
for (const name of read.names()) if (!name.endsWith('/')) files[name] = await read(name, true)
const shade = fill => `<w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/></w:tcPr>`,
  part = (type, inside) => `<w:tblStylePr w:type="${type}">${inside}</w:tblStylePr>`
const style =
  '<w:style w:type="table" w:customStyle="1" w:styleId="Foreign"><w:name w:val="Foreign"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblStyleRowBandSize w:val="1"/></w:tblPr>' +
  part(
    'firstRow',
    '<w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr><w:tcPr><w:tcBorders><w:bottom w:val="single" w:sz="12" w:space="0" w:color="FF0000"/></w:tcBorders><w:shd w:val="clear" w:color="auto" w:fill="1F4E79"/></w:tcPr>'
  ) +
  part('firstCol', '<w:rPr><w:b/></w:rPr>') +
  part('band1Horz', shade('DEEBF7')) +
  '</w:style>'
files['word/styles.xml'] = strToU8(text(files['word/styles.xml']).replace('</w:styles>', style + '</w:styles>'))
const cell = (t, more = '') =>
    `<w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/>${more}</w:tcPr><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`,
  row = cells => `<w:tr>${cells.join('')}</w:tr>`
const table =
  '<w:tbl><w:tblPr><w:tblStyle w:val="Foreign"/><w:tblW w:w="0" w:type="auto"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid><w:gridCol w:w="2000"/><w:gridCol w:w="2000"/></w:tblGrid>' +
  row([cell('h1'), cell('h2')]) +
  row([cell('a1'), cell('a2')]) +
  row([cell('b1'), cell('b2', '<w:shd w:val="clear" w:color="auto" w:fill="FFFF00"/>')]) +
  row([cell('c1'), cell('c2')]) +
  '</w:tbl>'
files['word/document.xml'] = strToU8(
  text(files['word/document.xml']).replace(
    /(<w:body>)[\s\S]*(<w:sectPr\b[\s\S]*<\/w:body>)/,
    (_, a, z) => a + '<w:p><w:r><w:t>before</w:t></w:r></w:p>' + table + '<w:p><w:r><w:t>after</w:t></w:r></w:p>' + z
  )
)
const bytes = zipSync(files)
const open = async () => {
  await openWord(new File([bytes], 'מסמך.docx'))
  await settle(700)
}
const saved = async () => {
  const made = (await writeWordDocx(view().state.doc, app.meta, app.tab.wordPkg)).bytes
  return /<w:tbl>[\s\S]*<\/w:tbl>/.exec(text(await zipParts(made.slice().buffer)('word/document.xml', true)))[0]
}
const props = xml => /<w:tblPr>[\s\S]*?<\/w:tblPr>/.exec(xml)[0]
const caret = word => {
  let at = 0
  view().state.doc.descendants((n, pos) => void (n.isText && n.text === word && (at = pos + 1)))
  view().dispatch(view().state.tr.setSelection(TextSelection.create(view().state.doc, at)))
}
/** [רקע, צבע האותיות, מודגש] של כל תא, והקו שמתחת לכותרת */
const seen = () => {
  const cells = [...view().dom.querySelectorAll('table td, table th')]
  return cells
    .map(c => {
      const p = getComputedStyle(c.querySelector('p'))
      return [c.textContent.trim(), getComputedStyle(c).backgroundColor, p.color, p.fontWeight].join(' ')
    })
    .concat(getComputedStyle(cells[0]).borderBottom)
}

await open()
o.open = seen()
const first = await saved()
o.untouched = first.replace(/<w:tbl>/, '') === table.replace(/<w:tbl>/, '')
caret('a1')
o.active = ['header', 'total', 'rows', 'first'].map(x => commands.get('table_opt_' + x).active(view().state))

runCommand('table_row')
await settle(200)
o.added = seen()
const grown = await saved()
o.addedFile = [props(grown) === props(table), grown.match(/<w:shd /g).length]

runCommand('table_opt_header')
await settle(200)
o.noHeader = seen().slice(0, 4)
o.noHeaderFile = props(await saved())
runCommand('undo')
o.back = commands.get('table_opt_header').active(view().state)

runCommand('table_look_clear')
await settle(200)
o.cleared = seen().slice(0, 3)
o.clearedFile = props(await saved())

// בהמרה לחיבור ‎.ktav לא נשאר מאפיין של Word
await open()
await convertWord()
await settle(500)
view().state.doc.descendants(n => void (n.type.name === 'table' && (o.converted = [n.attrs.face, n.attrs.gaps])))
o.errors = app.errors.map(e => String(e.message || e))
return o
