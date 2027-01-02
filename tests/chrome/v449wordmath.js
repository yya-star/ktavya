// נוסחה במסמך Word פתוח היא אובייקט אחד: עריכה בכל מקום בפסקה, סימון, עיצוב, חלוקה ומעקב שינויים משאירים אותה בקובץ
// בדיוק כמו שהייתה, עם השברים והשורשים. היא נמחקת ומועתקת בשלמותה, גם בהערה
const { zipSync, strToU8 } = await import('fflate')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { markHere } = await import('ky/src/editor/indexmarks.js')
const { runCommand } = await import('ky/src/commands.js')
const { packObjects, pasteObjects } = await import('ky/src/word/objectpaste.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  M = 'http://schemas.openxmlformats.org/officeDocument/2006/math',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/'
const text = t => `<w:r><w:t xml:space="preserve">${t}</w:t></w:r>`,
  r = t => `<m:r><w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t>${t}</m:t></m:r>`,
  fraction = `<m:f><m:fPr><m:type m:val="bar"/></m:fPr><m:num>${r('אב')}</m:num><m:den>${r('xy')}</m:den></m:f>`,
  inline = `<m:oMath>${fraction}${r('+')}<m:rad><m:deg/><m:e>${r('z')}</m:e></m:rad></m:oMath>`,
  lone = `<m:oMathPara><m:oMathParaPr><m:jc m:val="center"/></m:oMathParaPr><m:oMath>${r('E=mc')}</m:oMath></m:oMathPara>`,
  small = `<m:oMath>${r('n+1')}</m:oMath>`
const note = `<w:r><w:footnoteReference w:id="1"/></w:r>`
const BODY = `<w:p>${text('ענן ')}${inline}${text(' גשם')}${note}</w:p><w:p>${lone}</w:p><w:p>${text('סוף')}</w:p>`
const part = name =>
  `<Override PartName="/word/${name}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${name === 'document' ? 'document.main' : name}+xml"/>`
const make = math =>
  zipSync({
    '[Content_Types].xml': strToU8(
      `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part('document')}${part('footnotes')}</Types>`
    ),
    '_rels/.rels': strToU8(
      `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
    ),
    'word/_rels/document.xml.rels': strToU8(
      `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/footnotes" Target="footnotes.xml"/></Relationships>`
    ),
    'word/footnotes.xml': strToU8(
      `<w:footnotes xmlns:w="${W}" xmlns:m="${math}"><w:footnote w:id="1"><w:p><w:r><w:footnoteRef/></w:r>${text(' שלג ')}${small}${text(' ברד')}</w:p></w:footnote></w:footnotes>`
    ),
    'word/document.xml': strToU8(
      `<w:document xmlns:w="${W}" xmlns:m="${math}" xmlns:r="${OFFICE}"><w:body>${BODY}<w:sectPr/></w:body></w:document>`
    )
  })
const open = async (math = M) => {
  await F.openFile(new File([make(math)], 'נוסחה.docx'))
  await wait(300)
}
const files = async () => {
  const { bytes } = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg),
    read = zipParts(bytes.slice().buffer),
    get = async name => new TextDecoder().decode(await read(name, true)),
    body = await get('word/document.xml'),
    notes = await get('word/footnotes.xml')
  for (const xml of [body, notes])
    if (new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('parsererror').length)
      throw Error('הקובץ לא תקין')
  return { body, notes }
}
const times = (xml, part) => xml.split(part).length - 1
/** כמה פעמים כל נוסחה נמצאת בקובץ, בדיוק כמו שהייתה */
const kept = async () => {
  const { body, notes } = await files()
  return [times(body, inline), times(body, lone), times(notes, small)].join(' ')
}
const view = () => app.view,
  state = () => app.view.state
const first = () => ({ from: 1, to: 1 + state().doc.firstChild.content.size })
/** אותה פעולה בכל מקום בפסקה: כמה פעמים יצאה כל תוצאה */
async function everywhere(act) {
  const out = {}
  await open()
  const start = state(),
    { from, to } = first()
  for (let pos = from; pos <= to; pos++) {
    view().updateState(start)
    act(pos)
    const now = await kept()
    out[now] = (out[now] || 0) + 1
  }
  view().updateState(start)
  return out
}
const at = pos => view().dispatch(state().tr.setSelection(TextSelection.create(state().doc, pos)))
const find = test => {
  let found = -1
  state().doc.descendants((n, pos) => {
    if (found < 0 && test(n)) found = pos
  })
  return found
}
const out = {}
await open()
out.shown = state().doc.firstChild.children.map(n => (n.isText ? n.text : n.type.name + (n.attrs.math ? ' math' : '')))
out.dom = [...view().dom.querySelectorAll('.wo-math')].map(x => x.textContent)
out.same = await kept()
out.letter = await everywhere(pos => view().dispatch(state().tr.insertText('ת', pos)))
out.enter = await everywhere(pos => {
  if (state().doc.resolve(pos).depth === 1) view().dispatch(state().tr.split(pos))
})
out.mark = await everywhere(pos => {
  at(pos)
  markHere({ term: 'שלג', sub: '', see: null, bold: false, italic: false })
})
// מחיקה של תו אחד: הנוסחה נשארת שלמה או נמחקת כולה
out.erase = await everywhere(pos => pos < first().to && view().dispatch(state().tr.delete(pos, pos + 1)))
await open()
view().dispatch(state().tr.setSelection(TextSelection.create(state().doc, 1, state().doc.content.size - 1)))
runCommand('mark_bold')
out.bold = [await kept(), /<w:b\/>/.test((await files()).body)]
// הערה שנערכה לפני הנוסחה ואחריה
await open()
{
  const pos = find(n => n.type.name === 'note'),
    size = state().doc.nodeAt(pos).content.size
  view().dispatch(state().tr.insertText('ת', pos + 1 + size))
  view().dispatch(state().tr.insertText('ת', pos + 2))
  out.note = [await kept(), state().doc.nodeAt(pos).textContent]
}
// סימון למפתח בתוך הערה: הוא עצמו נכתב, והנוסחה שלידו נשארת. הערה חדשה נכתבת עם הנוסחה שהודבקה בה
await open()
{
  const pos = find(n => n.type.name === 'note'),
    { note } = state().schema.nodes,
    old = state().doc.nodeAt(pos)
  at(pos + 3)
  markHere({ term: 'שלג', sub: '', see: null, bold: false, italic: false })
  view().dispatch(state().tr.insert(1, note.create({ id: 'new', sys: old.attrs.sys }, old.content)))
  const { notes } = await files()
  out.noteMark = [times(notes, 'XE "שלג"'), times(notes, '</m:oMath>')]
}
// מעקב שינויים: הנוסחה נמחקת בתוך w:del, והקובץ נפתח ממנו
await open()
runCommand('track_changes')
{
  const pos = find(n => n.attrs.math),
    size = pos < 0 ? 1 : state().doc.nodeAt(pos).nodeSize
  view().dispatch(state().tr.delete(Math.max(pos, 1), Math.max(pos, 1) + size))
  const { body } = await files()
  out.tracked = [/<w:del\b[^>]*><m:oMath>/.test(body), times(body, inline)]
}
runCommand('track_changes')
// העתקה לאותו מסמך ולמסמך אחר
await open()
{
  const copy = state().doc.slice(1, first().to),
    was = app.tab.wordPkg,
    packed = packObjects(copy, was),
    { dom } = view().serializeForClipboard(copy)
  await wait(300)
  const paste = () => view().pasteHTML(pasteObjects(dom.innerHTML, view(), packed))
  at(state().doc.content.size - 1)
  paste()
  out.copied = [await kept()]
  undo(state(), view().dispatch)
  out.copied.push(await kept())
  await open()
  at(state().doc.content.size - 1)
  paste()
  const { body } = await files()
  out.copied.push(times(body.replace(/ xmlns:\w+="[^"]*"/g, ''), fraction))
}
// קובץ שנשמר במבנה המחמיר של Word: הנוסחאות שלו לא הוצגו כלל
await open('http://purl.oclc.org/ooxml/officeDocument/math')
out.strict = [find(n => n.attrs.math) > 0, await kept()]
return out
