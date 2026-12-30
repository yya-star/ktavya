// מסמך Word: רמת כותרת והעברת פרק נכתבות לקובץ, ומה שלא זז נשאר כמו במקור; תצוגה, מעבר אל וקריאה עובדים בלי לשנות את המסמך.
// וגם: חיבור רגיל – פרק שעבר ורמות שהשתנו יוצאים ל־Word ונקראים חזרה
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const { wordCommandLimit } = await import('ky/src/commands/availability.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const F = await import('ky/src/io/fileops.js')
const { zipParts, readDocx } = await import('ky/src/io/docx.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { stepSection, shiftSection } = await import('ky/src/commands/headingtree.js')
const { headingTree } = await import('ky/src/doc/headingtree.js')
const { TextSelection } = await import('prosemirror-state')
const { zipSync, strToU8 } = await import('fflate')
const wait = ms => new Promise(r => setTimeout(r, ms))
const text = new TextDecoder(),
  o = {}
const src = Uint8Array.from(atob(window.FIX['pydocx.docx']), c => c.charCodeAt(0))
const p = (t, style) =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`
const read = zipParts(src.buffer.slice(0)),
  files = {}
for (const name of read.names()) if (!name.endsWith('/')) files[name] = await read(name, true)
const old = text.decode(files['word/document.xml'])
const body =
  p('פרק א', 'Heading1') + p('תוכן א') + p('תת פרק', 'Heading2') + p('תוכן ב') + p('פרק ב', 'Heading1') + p('תוכן ג')
files['word/document.xml'] = strToU8(
  old.slice(0, old.indexOf('<w:body>') + 8) + body + old.slice(old.lastIndexOf('<w:sectPr'))
)
await F.openWord(new File([zipSync(files)], 'headings.docx'))
await wait(900)
const v = app.view
const save = async () => {
  const made = await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)
  const b = made.bytes.buffer.slice(made.bytes.byteOffset, made.bytes.byteOffset + made.bytes.byteLength)
  const xml = await zipParts(b)('word/document.xml')
  const rows = [...xml.getElementsByTagNameNS('*', 'p')].slice(0, 6).map(x => {
    const style = x.getElementsByTagNameNS('*', 'pStyle')[0]
    return (style ? style.getAttribute('w:val') + ':' : '') + x.textContent
  })
  return { rows, kept: made.report.kept }
}
o.untouched = await save()
const id = name => headingTree(v.state.doc).find(h => h.node.textContent.includes(name)).id
o.tree = headingTree(v.state.doc).map(h => [h.level, h.node.textContent])

// תצוגה בלבד: המסמך לא משתנה
runCommand('zoom_width')
await wait(200)
runCommand('zoom_100')
runCommand('goto_page')
await wait(200)
o.goto = document.querySelector('.gt-status')?.textContent
document.querySelector('.dlg .dlg-x')?.click()
runCommand('word_count')
await wait(100)
o.words = document.querySelector('.wc-tbl tr:nth-child(3) td:last-child').textContent
document.querySelector('.dlg .dlg-x').click()
o.many = !!wordCommandLimit('zoom_many', { meta: app.meta })
await runCommand('read_mode')
await wait(700)
o.reading = document.querySelector('.read-page')?.textContent
window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
await wait(400)
o.stillUntouched = (await save()).kept === o.untouched.kept

shiftSection(id('תת'), -1)
o.promoted = await save()
runCommand('undo')
o.undone = (await save()).rows[2]
let pos = 0
v.state.doc.descendants((n, at) => {
  if (n.isTextblock && n.textContent === 'תת פרק') pos = at + 1
})
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos)))
runCommand('heading_demote')
o.demoted = (await save()).rows[2]
runCommand('undo')
stepSection(id('פרק ב'), -1)
o.moved = await save()
runCommand('undo')
o.back = (await save()).kept === o.untouched.kept

// ---------- חיבור רגיל, הלוך וחזור ----------
await app.file.newDoc('plain')
await wait(400)
const w = app.view,
  N = schema.nodes
const H = (level, t) => N.heading.create({ id: newId(), level }, schema.text(t))
const P = t => N.paragraph.create({ id: newId() }, schema.text(t))
w.dispatch(
  w.state.tr.replaceWith(0, w.state.doc.content.size, [
    H(1, 'א'),
    P('תוכן א'),
    H(2, 'ב'),
    P('תוכן ב'),
    H(1, 'ג'),
    P('תוכן ג')
  ])
)
const last = headingTree(w.state.doc).at(-1).id
stepSection(last, -1)
shiftSection(last, 1)
const got = await readDocx(await exportDOCX(w.state.doc, app.meta, {}).blob.arrayBuffer())
const flat = doc => {
  const out = []
  doc.forEach(n => out.push((n.type.name === 'heading' ? n.attrs.level + ':' : '') + n.textContent))
  return out
}
o.docx = [flat(w.state.doc), flat(got.doc)]
return o
