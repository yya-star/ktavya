// פיצול ההערות לסוגים לפי צבע, גופן, מילות פתיחה וסגנון, במסמך Word פתוח (tests/shared/notes-foreign.docx) ובחיבור
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { wordTraits, colorName, byOpening } = await import('ky/src/word/notetraits.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { schema } = await import('ky/src/doc/schema.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const save = async () => (await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes
// תוכן החלקים שבקובץ, כי התאריכים שב־zip משתנים
const partsOf = async bytes => {
  const read = zipParts(bytes.slice().buffer),
    all = []
  for (const name of read.names()) all.push(name, new TextDecoder().decode(await read(name, true)))
  return JSON.stringify(all)
}
const same = async (a, b) => (await partsOf(a)) === (await partsOf(b))
const notes = () => {
  const all = []
  app.view.state.doc.descendants((n, pos) => (n.type.name === 'note' ? all.push({ n, pos }) && false : true))
  return all
}
const kinds = () => notes().map(x => app.meta.systems.find(s => s.id === x.n.attrs.sys)?.name)
const text = () => JSON.stringify([app.view.state.doc.textContent, notes().map(x => x.n.textContent)])
const box = () => [...document.querySelectorAll('.dlg-back')].at(-1)
const rows = () =>
  [...box().querySelectorAll('.split-rows .br-row')].map(r => [
    r.querySelector('.l').textContent,
    r.querySelector('select').value,
    r.querySelector('input').hidden ? '' : r.querySelector('input').value
  ])
const by = (value, words) => {
  const way = box().querySelector('select[aria-label="לפי"]')
  way.value = value
  way.dispatchEvent(new Event('change'))
  if (words == null) return
  const input = box().querySelector('input[aria-label="מילות הפתיחה"]')
  input.value = words
  input.dispatchEvent(new Event('input'))
}
const press = async label => {
  ;[...box().querySelectorAll('button')].find(b => b.textContent === label).click()
  await wait(300)
}
const ask = async () => {
  runCommand('notes_split')
  await wait(500)
}
const out = {}
out.names = ['#c00000', '#0070c0', '#00b050', '#7f7f7f', '#000000', '#ffc000', '#7030a0'].map(colorName)

const bytes = Uint8Array.from(atob(window.NOTEDOCS.files['notes-foreign.docx']), c => c.charCodeAt(0))
await F.openFile(new File([bytes], 'notes-foreign.docx'))
await wait(700)
const traits = await wordTraits(app.tab.wordPkg),
  before = await save(),
  was = text(),
  first = kinds()
out.first = first
out.traits = notes().map(x => traits.get(x.n.attrs.id))

// גופן ישיר בהערה של הקובץ, וגופן שבא מהסגנון של הסגנון
const { zipSync, strToU8 } = await import('fflate')
const read = zipParts(bytes.slice().buffer),
  files = {}
for (const name of read.names()) files[name] = await read(name, true)
const edit = (name, change) => (files[name] = strToU8(change(new TextDecoder().decode(files[name]))))
edit('word/styles.xml', x => x.replace('<w:szCs w:val="20"/>', '<w:rFonts w:cs="Narkisim"/>$&'))
edit('word/footnotes.xml', x =>
  x.replace(/<w:rtl\/><\/w:rPr>(?=<w:t xml:space="preserve">צוק קשת)/, '<w:rFonts w:cs="David"/>$&')
)
const b64 = btoa(Array.from(zipSync(files), c => String.fromCharCode(c)).join(''))
out.styleFont = [...(await wordTraits({ ...app.tab.wordPkg, b64 })).values()].map(t => t.font)

// לפי צבע, ומה שיוצא בקובץ
await ask()
out.opened = [box().querySelector('select').value, rows()]
const words = box().querySelector('input[aria-label="מילות הפתיחה"]')
out.wordsShown = [words.offsetWidth > 0]
by('words')
out.wordsShown.push(words.offsetWidth > 0)
by('color')
await press('פיצול')
out.color = kinds()
out.colorText = text() === was
out.buttons = [...document.querySelectorAll('.note-strip .note-tool[data-sys]')].map(b => b.textContent)
const split = await save()
runCommand('undo')
await wait(100)
out.undone = [await same(before, await save()), JSON.stringify(kinds()) === JSON.stringify(first)]
out.undoneButtons = document.querySelectorAll('.note-strip .note-tool[data-sys]').length

// לפי מילות פתיחה, ולפי הסגנון של עכשיו
await ask()
by('words', 'צוק, מפתח טירה')
out.wordRows = rows()
by('font')
out.fontRows = rows()
by('style')
out.styleRows = rows()
by('words', 'צוק, מפתח טירה')
await press('פיצול')
out.words = kinds()
runCommand('undo')
await wait(100)
out.wordsUndone = await same(before, await save())

// הקובץ שפוצל נפתח שוב באותם סוגים, והם נשארים גם בחיבור
await F.openFile(new File([split], 'split.docx'))
await wait(700)
out.again = kinds()
app.file.convertWord()
await wait(300)
const go = box() && [...box().querySelectorAll('button')].find(b => b.textContent === 'המרה')
go?.click()
await wait(600)
out.converted = [!app.meta.word, kinds(), text() === was]

// בחיבור: לפי הצבע של הטקסט בהערה, וניקוד ומירכאות לא מפריעים למילות הפתיחה
const note = (id, t, color) =>
  schema.nodes.note.create({ id, sys: 's4' }, schema.text(t, color ? [schema.marks.color.create({ color })] : []))
const para = schema.nodes.paragraph.create({ id: 'p1' }, [
  schema.text('ענן'),
  note('a', 'עֵץ "גבוה"', '#c00000'),
  schema.text(' קשת'),
  note('b', 'עץ נמוך'),
  schema.text(' רוח'),
  note('c', 'שלג', '#c00000')
])
const v = app.view
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, para))
await wait(100)
await ask()
out.ktavRows = [box().querySelector('select').value, rows()]
await press('פיצול')
out.ktav = kinds()
runCommand('undo')
await wait(100)
out.ktavUndone = kinds()
// גופן ישיר בטקסט של ההערה
v.dispatch(v.state.tr.addMark(notes()[1].pos + 1, notes()[1].pos + 4, schema.marks.font.create({ family: 'David' })))
await ask()
by('font')
out.ktavFont = rows()
await press('ביטול')
// הערה שסומנה כמחוקה במעקב השינויים לא נספרת
const [gone] = notes(),
  dead = schema.marks.del.create({ by: 'א', at: 1 })
v.dispatch(v.state.tr.setMeta('trackSettled', true).addMark(gone.pos, gone.pos + gone.n.nodeSize, dead))
await ask()
by('style')
out.withoutDeleted = rows()
await press('ביטול')
out.opening = notes().map(x => byOpening(['עץ', 'עץ גבוה'])({ node: x.n }))
return out
