// רושם – ניסוי Word: במצב Word מלא, הערה חדשה בסדרה (לא הראשית) נשמרת עם הסימן של רושם וסגנון הסדרה שלה,
// והסימנים של ההערות שאחריה מתעדכנים; בקריאה חזרה כל הערה בסדרה שלה.
const { app } = await import('ky/src/ctx.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { docxModes } = await import('ky/src/io/fileops/nativedocx.js')
const { openFile } = await import('ky/src/io/fileops/open.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const e = example('writing')
const bytes = new Uint8Array(await exportDOCX(e.doc, e.meta, { modes: docxModes(e.meta) }).blob.arrayBuffer())
app.prefs.wordFull = true
await openFile(new File([bytes], 'א.docx'))
await w(500)
// הערה חדשה בסדרה הראשונה (s1), לפני כל ההערות
let at = 0
app.view.state.doc.descendants((n, pos) => {
  if (!at && n.type.name === 'paragraph') at = pos + 3
  return !at
})
app.view.dispatch(
  app.view.state.tr.insert(at, schema.nodes.note.create({ id: 'nnew', sys: 's1' }, schema.text('ביאור חדש')))
)
await w(200)
const out = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)
const read = zipParts(out.bytes.buffer)
const xml = new TextDecoder().decode(await read('word/document.xml', true))
const refs = [
  ...xml.matchAll(
    /<w:rStyle w:val="([^"]+)"\/>(?:<w:rtl\/>)?<\/w:rPr><w:footnoteReference( w:customMarkFollows="1")? w:id="\d+"\/>(?:<w:t[^>]*>([^<]*)<\/w:t>)?/g
  )
]
const fn = new TextDecoder().decode(await read('word/footnotes.xml', true))
// הסימן בתחילת כל הערה, לפי הסדר בקובץ (אחרי המספור מחדש – כסדר ההופעה)
const inNotes = [...fn.matchAll(/<w:footnote w:id="\d+">([\s\S]*?)<\/w:footnote>/g)].map(
  m => /KtavyaRef_[^"]*"\/>(?:(?!<\/w:r>)[\s\S])*?<w:t[^>]*>([^<]*)</.exec(m[1])?.[1] || ''
)
const back = await readDocx(out.bytes.buffer)
const notes = []
back.doc.descendants(n => {
  if (n.type.name === 'note') notes.push(n.attrs.sys + ':' + n.textContent)
  return n.type.name !== 'note'
})
app.prefs.wordFull = false
return {
  firstRefs: refs.slice(0, 4).map(m => [m[1], !!m[2], m[3] || '']),
  count: refs.length,
  inNotes: inNotes.slice(0, 4),
  notes: notes.slice(0, 4),
  noMarkInText: !/\(א\)ביאור|^\(/.test(back.doc.textContent)
}
