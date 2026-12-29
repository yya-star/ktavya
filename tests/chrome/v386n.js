// הערות במצב Word: קובץ שבו קו ההפרדה וקו ההמשך של ההערות יושבים על 0 ו־1 (כך כותב LibreOffice) וההערות מתחילות ב־2.
// שמירה בלי שינוי, ושמירה אחרי הוספת הערה לפני הקיימות – לכל הערה מזהה משלה, והקווים נשארים
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { zipParts, readDocx } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { schema } = await import('ky/src/doc/schema.js')
const src = Uint8Array.from(atob(window.FIX['lo-footnotes.docx']), c => c.charCodeAt(0))
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const look = async bytes => {
  const read = zipParts(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  const xml = async name =>
    new DOMParser().parseFromString(new TextDecoder().decode(await read(name, true)), 'application/xml')
  const notes = [...(await xml('word/footnotes.xml')).getElementsByTagNameNS(W, 'footnote')].map(n => ({
    id: n.getAttributeNS(W, 'id'),
    type: n.getAttributeNS(W, 'type') || '',
    text: n.textContent.trim().slice(0, 40)
  }))
  const refs = [...(await xml('word/document.xml')).getElementsByTagNameNS(W, 'footnoteReference')].map(r =>
    r.getAttributeNS(W, 'id')
  )
  return {
    notes,
    refs,
    unique: new Set(notes.map(n => n.id)).size === notes.length,
    refsToNotes: refs.every(id => notes.some(n => n.id === id && !n.type))
  }
}
const out = { source: await look(src) }
const tab = await F.openWord(new File([src], 'lo-footnotes.docx'))
await new Promise(r => setTimeout(r, 500))
out.unchanged = await look((await writeWordDocx(app.view.state.doc, app.meta, tab.wordPkg)).bytes)
let first = null
app.view.state.doc.descendants((n, pos) => {
  if (first == null && n.type.name === 'note') first = pos
  return first == null
})
app.view.dispatch(
  app.view.state.tr.insert(first, schema.nodes.note.create({ id: 'v386n1', sys: 's4' }, schema.text('הערה חדשה')))
)
const edited = await writeWordDocx(app.view.state.doc, app.meta, tab.wordPkg)
out.added = await look(edited.bytes)
const back = await readDocx(edited.bytes.buffer.slice(0), { word: true })
out.reopened = []
back.doc.descendants(n => {
  if (n.type.name === 'note') out.reopened.push(n.textContent.slice(0, 40))
})
// מעבר שורה בתוך הערה נכתב עם w:type משלו, וההערה היא עדיין הערה: מקבלת מספר לפי הסדר ולא נשארת אחרי שהציון נמחק
const { zipSync, strToU8 } = await import('fflate')
const readSrc = zipParts(src.buffer.slice(0))
const files = {}
for (const name of readSrc.names()) if (!name.endsWith('/')) files[name] = await readSrc(name, true)
files['word/footnotes.xml'] = strToU8(
  new TextDecoder()
    .decode(files['word/footnotes.xml'])
    .replace(/(<w:footnote w:id="2">[\s\S]*?)(<w:t>)/, '$1<w:br w:type="textWrapping"/>$2')
)
out.breakWritten = new TextDecoder().decode(files['word/footnotes.xml']).includes('textWrapping')
const tab2 = await F.openWord(new File([zipSync(files)], 'break.docx'))
await new Promise(r => setTimeout(r, 500))
const write = async () => look((await writeWordDocx(app.view.state.doc, app.meta, tab2.wordPkg)).bytes)
const firstNote = () => {
  let at = null
  app.view.state.doc.descendants((n, pos) => {
    if (at == null && n.type.name === 'note') at = [pos, n.nodeSize]
    return at == null
  })
  return at
}
app.view.dispatch(
  app.view.state.tr.insert(
    firstNote()[0],
    schema.nodes.note.create({ id: 'v386n2', sys: 's4' }, schema.text('הערה חדשה'))
  )
)
out.breakInNote = await write()
for (let i = 0; i < 2; i++) {
  const [pos, size] = firstNote()
  app.view.dispatch(app.view.state.tr.delete(pos, pos + size))
}
out.breakNoteDeleted = await write()
return out
