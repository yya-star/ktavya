// רושם – ניסוי Word: כמה סדרות הערות שוליים ב־Word – לכל הערה סימן מותאם וסגנון של הסדרה שלה,
// ובקריאה חזרה הסימן לא נכנס לטקסט וכל הערה חוזרת לסדרה שלה. סדרה יחידה – המספור של Word.
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const e = example('writing'),
  N = schema.nodes
const note = (sys, txt) => N.note.create({ id: newId('n'), sys }, schema.text(txt))
const doc = N.doc.create(null, [
  N.paragraph.create({ id: newId() }, [
    schema.text('ראשון'),
    note('s1', 'ביאור אחד'),
    schema.text(' שני'),
    note('s4', 'הערת שוליים אחת'),
    schema.text(' שלישי'),
    note('s1', 'ביאור שני')
  ]),
  N.paragraph.create({ id: newId() }, [schema.text('רביעי'), note('s4', 'הערת שוליים שנייה')])
])
const xmlOf = async (d, modes) => {
  const { blob } = exportDOCX(d, e.meta, { modes })
  const buf = await blob.arrayBuffer()
  const read = zipParts(buf)
  const text = async name => new TextDecoder().decode(await read(name, true))
  return { buf, body: await text('word/document.xml'), notes: await text('word/footnotes.xml') }
}
const refs = xml =>
  [
    ...xml.matchAll(
      /<w:rStyle w:val="([^"]+)"\/><w:rtl\/><\/w:rPr><w:footnoteReference( w:customMarkFollows="1")? w:id="\d+"\/>(?:<w:t[^>]*>([^<]*)<\/w:t>)?/g
    )
  ].map(m => [m[1], !!m[2], m[3] || ''])
const two = await xmlOf(doc, { s1: 'footnote', s4: 'footnote' })
const back = await readDocx(two.buf)
const notesBack = []
back.doc.descendants(n => {
  if (n.type.name === 'note') notesBack.push([n.attrs.sys, n.textContent])
  return true
})
const bodyText = []
back.doc.forEach(n => bodyText.push(n.textContent))
// סדרה אחת בלבד בשוליים: בלי סימן מותאם
const one = await xmlOf(doc, { s1: 'end', s4: 'footnote' })
return {
  twoRefs: refs(two.body),
  noteMarks: [...two.notes.matchAll(/<w:footnote w:id="\d+"><w:p>.*?<\/w:pPr>(<w:r>.*?<\/w:r>)/g)].map(m =>
    m[1].includes('footnoteRef') ? 'auto' : m[1].replace(/<[^>]+>/g, '')
  ),
  notesBack,
  bodyText,
  oneRefs: refs(one.body)
}
