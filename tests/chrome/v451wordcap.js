// אות פותחת במסמך Word פתוח היא פסקה משלה עם w:framePr, כמו ב־Word: מוסיפים, משנים גובה ומסירים, ומה שבקובץ נשמר.
// הוספה והסרה מחזירות את הקובץ בדיוק כמו שהיה, ובהדבקה לחיבור של רושם האות חוזרת לפסקה כאות פתיחה
const { zipSync, strToU8 } = await import('fflate')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { pasteObjects } = await import('ky/src/word/objectpaste.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/'
const run = (t, props = '') => `<w:r><w:rPr>${props}<w:rtl/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`
const LONG = 'ענן שלג ברד רוח גשם ערפל '.repeat(12).trim()
const OWN = `<w:p><w:pPr><w:keepNext/><w:framePr w:dropCap="drop" w:lines="3" w:hSpace="144" w:wrap="around" w:vAnchor="text" w:hAnchor="text"/><w:bidi/><w:spacing w:after="0" w:line="864" w:lineRule="exact"/></w:pPr>${run('ש', '<w:position w:val="-8"/><w:szCs w:val="110"/>')}</w:p>`
const MARGIN = OWN.replace('"drop"', '"margin"').replace('"text"/>', '"page"/>')
const table = `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="4000"/></w:tblGrid><w:tr><w:tc><w:tcPr/><w:p>${run('תא בטבלה')}</w:p></w:tc></w:tr></w:tbl>`
const p = (t, props = '') => `<w:p><w:pPr>${props}<w:bidi/></w:pPr>${t}</w:p>`
const BODY = [
  p(run('ע\u05b8נן ') + run(LONG, '<w:bCs/>'), '<w:pageBreakBefore/>'),
  OWN,
  p(run('לג ' + LONG)),
  MARGIN,
  p(run('וח ' + LONG)),
  table,
  p(run('סוף'))
].join('')
const file = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
  ),
  '_rels/.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/document.xml': strToU8(
    `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body>${BODY}<w:sectPr/></w:body></w:document>`
  )
})
const open = async () => {
  await F.openFile(new File([file], 'אות.docx'))
  await wait(300)
}
const bytesNow = async () => (await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes
const saved = async () => {
  const read = zipParts((await bytesNow()).slice().buffer),
    xml = new TextDecoder().decode(await read('word/document.xml', true))
  if (new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('parsererror').length)
    throw Error('הקובץ לא תקין')
  return xml.slice(xml.indexOf('<w:body>') + 8, xml.lastIndexOf('<w:sectPr'))
}
const paras = xml => xml.match(/<w:p[ >].*?<\/w:p>/g)
const at = (index, offset = 0) => {
  let pos = 0
  for (let i = 0; i < index; i++) pos += app.view.state.doc.child(i).nodeSize
  app.view.dispatch(app.view.state.tr.setSelection(TextSelection.near(app.view.state.doc.resolve(pos + 1 + offset))))
}
const caps = () =>
  app.view.state.doc.children
    .map(n => (n.attrs.cap ? n.textContent + n.attrs.cap.lines + (n.attrs.cap.margin ? 'm' : '') : '-'))
    .join(' ')
const attrsOf = (xml, tag) => xml.match(new RegExp(`<w:${tag} [^>]*>`))?.[0]
const out = {}

await open()
out.read = caps()
const clean = await saved()
out.untouched = clean === BODY
// התצוגה: הפסקה זורמת לצד האות, והאות בשוליים עומדת מחוץ לטקסט
const box = i => app.view.dom.children[i].getBoundingClientRect()
const lineStarts = i => {
  const range = document.createRange()
  range.selectNodeContents(app.view.dom.children[i])
  const lines = new Map()
  for (const r of range.getClientRects())
    lines.set(Math.round(r.top), Math.max(lines.get(Math.round(r.top)) || 0, r.right))
  return [...lines.values()]
}
const beside = i => {
  const edge = box(i).right
  return lineStarts(i).filter(x => edge - x > 10).length
}
out.besideOwn = beside(2)
out.besideMargin = beside(4)

// הוספה: האות והניקוד שלה, מעבר העמוד עובר איתה, ושאר הפסקאות לא משתנות
at(0, 5)
runCommand('dropcap')
out.added = caps()
out.besideNew = beside(1)
out.active = ['dropcap_2', 'dropcap_3'].map(id => !!commands.get(id).active())
let xml = paras(await saved())
out.newFrame = attrsOf(xml[0], 'framePr')
out.newLetter = xml[0].match(/<w:t[^>]*>(.*?)<\/w:t>/)[1]
out.exact = /w:lineRule="exact"/.test(xml[0]) && /<w:position w:val="-\d/.test(xml[0]) && /<w:bidi\/>/.test(xml[0])
out.pageBreak = xml.map(x => /pageBreakBefore/.test(x)).join()
out.others = xml.slice(2).join('') === paras(clean).slice(1).join('')
// הקובץ שנשמר נפתח אותו דבר
const again = caps()
await F.openFile(new File([await bytesNow()], 'שוב.docx'))
await wait(300)
out.reopened = caps() === again

await open()
at(0, 5)
runCommand('dropcap_4')
out.four = caps().split(' ')[0]
runCommand('dropcap')
out.removedSame = (await saved()) === BODY
undo(app.view.state, app.view.dispatch)
out.undo = caps().split(' ')[0]
at(1)
app.view.someProp('handleKeyDown', f => f(app.view, new KeyboardEvent('keydown', { key: 'Backspace' })))
out.backspace = [caps().split(' ')[0], (await saved()) === BODY]

// שינוי גובה של אות שבאה מהקובץ: המרחק מהטקסט נשאר
at(1)
runCommand('dropcap_2')
xml = paras(await saved())
out.changed = attrsOf(xml[1], 'framePr')
out.changedKept = xml[2] === paras(BODY)[2]
at(4, 3)
runCommand('dropcap_2')
out.margin = attrsOf(paras(await saved())[3], 'framePr')
runCommand('dropcap')
out.joined = [caps(), app.view.state.doc.child(3).textContent.slice(0, 4)]

// בטבלה ובמעקב שינויים אין אות פותחת
at(4, 3)
out.table = [runCommand('dropcap') !== false, caps()]
out.count = app.view.state.doc.childCount
app.meta.settings.track = true
at(0, 3)
runCommand('dropcap')
out.tracked = caps()
app.meta.settings.track = false

// העתקה של האות עם הפסקה שלה באותו מסמך
await open()
const { doc } = app.view.state,
  start = doc.child(0).nodeSize
app.view.dispatch(
  app.view.state.tr.setSelection(TextSelection.create(doc, start + 1, start + doc.child(1).nodeSize + 9))
)
const clipboardData = new DataTransfer()
app.view.dom.dispatchEvent(new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }))
at(app.view.state.doc.childCount - 1, 3)
app.view.dispatch(app.view.state.tr.split(app.view.state.selection.from))
const { dispatchPaste } = await import('ky/src/editor/clipread.js')
dispatchPaste(app.view, { html: clipboardData.getData('text/html'), text: clipboardData.getData('text/plain') })
await wait(200)
out.copied = caps()

// הדבקה בחיבור של רושם
const html = '<p data-wcap="2" data-pm-slice="0 0 []">ש</p><p>לג</p>'
const kept = app.meta.word
app.meta.word = null
out.pasted = pasteObjects(html, app.view, null)
app.meta.word = kept

// המרה לחיבור רושם: האות חוזרת לפסקה שלה, ואפשר להסיר אותה שם
await open()
at(0, 5)
runCommand('dropcap_2')
await F.convertWord()
await wait(300)
const book = () =>
  app.view.state.doc.children
    .filter(n => n.type.name === 'paragraph')
    .map(n => `${n.textContent.slice(0, 4)}:${n.attrs.dropcap}:${n.attrs.cap}:${n.attrs.breakBefore}`)
out.converted = book()
out.letterMarks = app.view.state.doc.firstChild.firstChild.marks.map(m => m.type.name)
at(0, 5)
runCommand('dropcap')
out.convertedRemoved = book()[0]
// קריאה בלי מצב Word (פתיחה עם המרה)
const { readDocx } = await import('ky/src/io/docx.js')
out.readConverted = (await readDocx(file.slice().buffer)).doc.children
  .filter(n => n.type.name === 'paragraph')
  .map(n => `${n.textContent.slice(0, 4)}:${n.attrs.dropcap}:${n.attrs.cap}`)
return out
