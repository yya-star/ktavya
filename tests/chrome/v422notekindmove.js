// סוגי הערות במסמך Word פתוח: בחירת סוג, העברת הערה מסוג לסוג, וסוג חדש. בקובץ משתנים רק הסגנונות של ההערה שעברה
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { newKind } = await import('ky/src/word/wordmode/notekinds.js')
const { usableSystems } = await import('ky/src/doc/notetypes.js')
const { noteTypeItems } = await import('ky/src/ui/notes/quicknotes.js')
const { changeNoteType } = await import('ky/src/editor/notes/convert.js')
const { createNote, openNoteById } = await import('ky/src/editor/notes.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const kids = (el, name) => [...(el?.children || [])].filter(c => c.localName === name)
const val = (el, ...way) => way.reduce((e, name) => kids(e, name)[0], el)?.getAttributeNS(W, 'val') || null
const parse = xml => new DOMParser().parseFromString(xml, 'application/xml').documentElement
const open = async (bytes, name) => {
  await F.openFile(new File([bytes], name))
  await wait(700)
}
const save = async () => (await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes
const partsOf = async bytes => {
  const read = zipParts(bytes.slice().buffer),
    all = {}
  for (const name of read.names()) all[name] = new TextDecoder().decode(await read(name, true))
  return all
}
/** כל הערה בקובץ: סגנון הציון, צבע ישיר, סגנון כל פסקה, סגנון הציון שבראשה, והטקסט */
function notesIn(parts) {
  const names = new Map(
      kids(parse(parts['word/styles.xml']), 'style').map(s => [s.getAttributeNS(W, 'styleId'), val(s, 'name')])
    ),
    nameOf = id => (id ? names.get(id) || 'אין סגנון כזה: ' + id : '-')
  return [...parse(parts['word/document.xml']).getElementsByTagNameNS(W, 'r')].flatMap(r => {
    const ref = kids(r, 'footnoteReference')[0] || kids(r, 'endnoteReference')[0]
    if (!ref) return []
    const kind = ref.localName.replace('Reference', ''),
      note = kids(parse(parts[`word/${kind}s.xml`]), kind).find(
        n => n.getAttributeNS(W, 'id') === ref.getAttributeNS(W, 'id')
      ),
      paras = kids(note, 'p'),
      head = note.getElementsByTagNameNS(W, kind + 'Ref')[0]
    return [
      [
        kind === 'endnote' ? 'סוף' : 'שוליים',
        nameOf(val(r, 'rPr', 'rStyle')),
        val(r, 'rPr', 'color') || '',
        paras.map(p => nameOf(val(p, 'pPr', 'pStyle'))).join(' + '),
        nameOf(val(head?.parentElement, 'rPr', 'rStyle')),
        paras.map(p => p.textContent.trim()).join(' / ')
      ].join(' | ')
    ]
  })
}
const notes = () => {
  const all = []
  app.view.state.doc.descendants((n, pos) => (n.type.name === 'note' ? all.push({ n, pos }) && false : true))
  return all
}
const sysOf = name => app.meta.systems.find(s => s.name === name)
const changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k])
/** רק ההערות שהשתנו */
const diff = (a, b) => b.map((x, i) => (x === a[i] ? null : [a[i], x])).filter(Boolean)
/** הקובץ בלי שמות הסגנונות של ההערות: בהעברה בין הערות שוליים שום דבר אחר לא משתנה */
const bare = parts =>
  ['word/document.xml', 'word/footnotes.xml'].map(k =>
    parts[k].replace(/<w:[pr]Style w:val="[^"]*"\/>|<w:rPr><\/w:rPr>|<w:rPr\/>/g, '')
  )
const out = {}

const bytes = Uint8Array.from(atob(window.NOTEDOCS.files['notes-foreign.docx']), c => c.charCodeAt(0))
await open(bytes, 'notes-foreign.docx')
const before = await partsOf(await save()),
  was = notesIn(before)
out.types = usableSystems(app.meta).map(s => s.name)
out.buttons = [...document.querySelectorAll('.note-strip .note-tool[data-sys]')].map(b => b.textContent)
out.add = [!document.querySelector('.note-strip .note-add').hidden, noteTypeItems().map(i => i.label)]

// כל ההערות מסוג אחד לסוג אחר, וביטול אחד
const moves = [
  ['הערות אלון', 'My Notes'],
  ['My Notes', 'הערות שוליים'],
  ['הערות שוליים', 'ציון ברוש'],
  ['ציון ברוש', 'הערות אלון'],
  ['הערות אלון', app.meta.systems.find(s => s.id === 's5').name]
]
out.moves = []
for (const [from, to] of moves) {
  const count = changeNoteType(sysOf(from).id, sysOf(to).id),
    after = await partsOf(await save())
  const o = { from, to, count, notes: diff(was, notesIn(after)), parts: changed(before, after) }
  o.only = bare(before).every((x, i) => x === bare(after)[i])
  runCommand('undo')
  await wait(50)
  o.undone = changed(before, await partsOf(await save())).length === 0
  out.moves.push(o)
}

// הערה פתוחה: "העברת ביאור למערכת" מציע רק מה שיש במסמך
openNoteById(notes()[0].n.attrs.id)
await wait(200)
runCommand('transfer')
await wait(200)
out.dialog = [...document.querySelectorAll('.dlg-back select option')].map(x => x.textContent)
const select = document.querySelector('.dlg-back select')
select.value = sysOf('My Notes').id
document.querySelector('.dlg-back .dlg-foot .pri').click()
await wait(300)
document.activeElement.blur?.()
runCommand('back_to_anchor')
await wait(200)
out.one = diff(was, notesIn(await partsOf(await save())))
runCommand('undo')
await wait(50)
out.oneUndone = changed(before, await partsOf(await save())).length === 0

// סוג חדש: הערה חדשה בו, והערה שעברה אליו ונערכה
const made = newKind(app.meta, ' גשם,  ענן ')
const { editorHooks } = await import('ky/src/ctx/editor.js')
editorHooks.metaChanged()
await wait(200)
out.made = [made.made, made.system.name, made.system.color, newKind(app.meta, 'גשם ענן').made]
out.regular = newKind(app.meta, 'הערות שוליים').system.id
out.madeButton = [...document.querySelectorAll('.note-strip .note-tool[data-sys]')].map(b => b.textContent)
const unused = await partsOf(await save())
out.unused = changed(before, unused)
changeNoteType(sysOf('הערות אלון').id, made.system.id)
const first = notes()[0]
app.view.dispatch(app.view.state.tr.insertText(' קשת', first.pos + first.n.nodeSize - 1))
const { TextSelection } = await import('prosemirror-state')
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, 2)))
createNote(app.view, made.system.id, { text: 'רוח ושלג', noOpen: true })
await wait(100)
const file = await save(),
  parts = await partsOf(file)
out.madeNotes = notesIn(parts)
out.madeStyles = kids(parse(parts['word/styles.xml']), 'style')
  .filter(s => val(s, 'name')?.startsWith('רושם – '))
  .map(s => [val(s, 'name'), val(s, 'basedOn'), val(s, 'rPr', 'color')])

// הקובץ נפתח שוב, והסוג החדש נשאר
await open(file, 'again.docx')
out.again = [
  usableSystems(app.meta).map(s => s.name),
  notes().map(x => app.meta.systems.find(s => s.id === x.n.attrs.sys).name),
  app.meta.systems.find(s => s.name === 'גשם ענן')?.color
]
const again = await partsOf(file)
out.stable = changed(again, await partsOf(await save()))
await F.convertWord()
await wait(300)
out.converted = notes().map(x => app.meta.systems.find(s => s.id === x.n.attrs.sys)?.name)
return out
