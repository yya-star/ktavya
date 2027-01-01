// הגדרות ההערות במסמך Word פתוח: נקראות מהמקטע ומהגדרות המסמך, נכתבות בכל המקטעים, ומה שלא שינו נשאר כמו שהיה.
// סימן משלה להערה (customMarkFollows): נקרא, נשמר בעריכה, מוחלף, יורד ונוסף.
const { zipSync, strToU8 } = await import('fflate')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx, WORD_OFF } = await import('ky/src/word/wordmode.js')
const { noteSettings, setNoteSettings } = await import('ky/src/word/wordmode/noteSettings.js')
const { setNoteMark } = await import('ky/src/commands/notenumbers.js')
const { footnotesDialog } = await import('ky/src/ui/dialogs/footnotes.js')
const { allNotes, findNote } = await import('ky/src/editor/notes.js')
const { commands } = await import('ky/src/commands.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/',
  WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml.',
  parts = ['footnotes', 'endnotes', 'settings', 'styles']
const t = text => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`,
  style = '<w:rPr><w:rStyle w:val="Ref"/></w:rPr>',
  ref = (kind, id) => `<w:r>${style}<w:${kind}Reference w:id="${id}"/></w:r>`,
  own = (id, sign) => `<w:r>${style}<w:footnoteReference w:customMarkFollows="1" w:id="${id}"/>${sign}</w:r>`,
  note = (kind, id, text, sign) =>
    `<w:${kind} w:id="${id}"><w:p><w:r>${style}${sign || `<w:${kind}Ref/>`}</w:r>${t(' ' + text)}</w:p></w:${kind}>`,
  star = '<w:t>*</w:t>',
  LONG = 'אחרי הסימן טקסט ארוך',
  sym = '<w:sym w:font="Symbol" w:char="F02A"/>'
const body = (first, last) =>
  `<w:p>${t('ענן')}${ref('footnote', 1)}${t(' גשם')}${own(2, star)}${t(' שלג')}${ref('footnote', 3)}</w:p>` +
  `<w:p><w:pPr><w:sectPr><w:headerReference w:type="default" r:id="rIdH"/>${first}<w:pgSz w:w="9638" w:h="13606"/></w:sectPr></w:pPr>${t('ברד')}${own(4, sym)}</w:p>` +
  `<w:p>${t('נחל')}${ref('endnote', 1)}${t(' רוח')}${ref('footnote', 5)}</w:p><w:sectPr>${last}<w:pgSz w:w="9638" w:h="13606"/></w:sectPr>`
const docx = (first, last, settings, sign = star) =>
  zipSync({
    '[Content_Types].xml': strToU8(
      `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${WML}document.main+xml"/>${parts.map(x => `<Override PartName="/word/${x}.xml" ContentType="${WML}${x}+xml"/>`).join('')}</Types>`
    ),
    '_rels/.rels': strToU8(
      `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
    ),
    'word/_rels/document.xml.rels': strToU8(
      `<Relationships xmlns="${PACKAGE}relationships">${parts.map((x, i) => `<Relationship Id="rId${i + 1}" Type="${OFFICE}/${x}" Target="${x}.xml"/>`).join('')}</Relationships>`
    ),
    'word/document.xml': strToU8(
      `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body>${body(first, last).replace(star, sign)}</w:body></w:document>`
    ),
    'word/footnotes.xml': strToU8(
      `<w:footnotes xmlns:w="${W}">${note('footnote', 1, 'אחת')}${note('footnote', 2, 'שתיים', star)}${note('footnote', 3, 'שלוש')}${note('footnote', 4, 'ארבע', sym)}${note('footnote', 5, 'חמש')}</w:footnotes>`
    ),
    'word/endnotes.xml': strToU8(`<w:endnotes xmlns:w="${W}">${note('endnote', 1, 'סיום')}</w:endnotes>`),
    'word/styles.xml': strToU8(
      `<w:styles xmlns:w="${W}"><w:style w:type="character" w:styleId="Ref"><w:name w:val="footnote reference"/></w:style></w:styles>`
    ),
    'word/settings.xml': strToU8(
      `<w:settings xmlns:w="${W}"><w:zoom w:percent="100"/>${settings}<w:compat/><w:decimalSymbol w:val="."/></w:settings>`
    )
  })
const open = async (...given) => {
  await F.openFile(new File([docx(...given)], 'הערות.docx'))
  await wait(600)
}
const part = async name => {
  const { bytes } = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg),
    read = zipParts(bytes.slice().buffer)
  return new TextDecoder().decode(await read(`word/${name}.xml`, true)).replace(/ xmlns:\w+="[^"]*"/g, '')
}
const props = xml => xml.match(/<w:(foot|end)notePr\b.*?(<\/w:\1notePr>|\/>(?=<w:(pgSz|endnotePr|compat)))/g) || [],
  notes = () => allNotes(app.view.state.doc),
  marks = () => notes().map(n => app.labels.get(n.id).mark),
  out = {}

// ---- ההגדרות ----
await open(
  '<w:footnotePr><w:numFmt w:val="lowerLetter"/></w:footnotePr>',
  '<w:footnotePr><w:numStart w:val="3"/></w:footnotePr>',
  '<w:footnotePr><w:pos w:val="beneathText"/><w:numFmt w:val="hebrew1"/><w:footnote w:id="-1"/></w:footnotePr>'
)
out.available = ['footnote_dialog', 'note_mark'].map(id => !WORD_OFF.has(id) && commands.has(id))
out.read = { foot: noteSettings(app.meta, 'foot'), end: noteSettings(app.meta, 'end'), marks: marks() }
const untouched = [await part('document'), await part('settings')]
out.untouched =
  untouched[0].includes(
    '<w:footnotePr><w:numFmt w:val="lowerLetter"/></w:footnotePr><w:pgSz w:w="9638" w:h="13606"/></w:sectPr></w:pPr>'
  ) && !untouched[0].includes('endnotePr')
const set = async (role, change) => {
  setNoteSettings(app.meta, role, { ...noteSettings(app.meta, role), ...change })
  app.metaChanged?.()
  await wait(50)
}
await set('foot', { start: 1, restart: 'eachPage' })
out.startOnly = [props(await part('document')), (await part('settings')) === untouched[1]]
await set('foot', { pos: 'pageBottom', fmt: 'num' })
await set('end', { pos: 'sectEnd', fmt: 'heb' })
out.all = { doc: props(await part('document')), settings: await part('settings'), marks: marks() }
const order = (await part('document')).match(/<w:sectPr>.*?<\/w:sectPr>/g)
out.order = order.map(s => s.match(/<w:(headerReference|footnotePr|endnotePr|pgSz)/g).map(x => x.slice(3)))

// ---- החלון ----
footnotesDialog()
await wait(150)
const dlg = document.querySelector('.foot-dialog')
out.dialog = [...dlg.querySelectorAll('select')].map(s => [s.value, s.options.length])
const resets = dlg.querySelectorAll('select')[2]
resets.value = 'eachSect'
resets.dispatchEvent(new Event('change'))
;[...dlg.querySelectorAll('button')].find(b => b.textContent === 'החלה').click()
await wait(200)
out.applied = [noteSettings(app.meta, 'foot').restart, props(await part('document'))[0]]

// ---- סימן משלה ----
await open('', '', '')
out.marks = marks()
// המספור של הערות הסיום שלא נקבע בקובץ אינו עובר לעימוד ולחיבור של רושם
const { bookNumbers } = await import('ky/src/word/wordmode/noteSettings.js')
out.book = bookNumbers(
  app.meta,
  app.meta.systems.find(s => s.role === 'end')
).markFmt
out.texts = notes().map(n => findNote(app.view.state.doc, n.id).node.textContent)
const ids = notes().map(n => n.id)
const runs = async () => ({
  body: (await part('document')).match(/<w:r>(?:(?!<\/w:r>).)*Reference.*?<\/w:r>/g).map(x => x.replaceAll(style, '')),
  notes: (await part('footnotes')).match(/<w:footnote .*?<\/w:footnote>/g).map(x => x.replaceAll(style, ''))
})
out.plain = await runs()
// עריכת הטקסט של הערות עם סימן, ושל הפסקה שלידן: הסימן נשאר
const type = (id, text) => {
  const { pos, node } = findNote(app.view.state.doc, id)
  app.view.dispatch(app.view.state.tr.insertText(text, pos + node.nodeSize - 1))
}
type(ids[1], ' ועוד')
type(ids[3], ' ועוד')
app.view.dispatch(app.view.state.tr.insertText('א', 1))
out.edited = await runs()
// סימן אחר, חזרה למספר, וסימן להערה שהיה לה מספר
setNoteMark(ids[1], '†')
setNoteMark(ids[3], '')
setNoteMark(ids[0], '§')
out.changed = { marks: marks(), ...(await runs()) }
// מחיקת הערה מוחקת גם את הסימן שלה
const gone = findNote(app.view.state.doc, ids[1])
app.view.dispatch(app.view.state.tr.delete(gone.pos, gone.pos + gone.node.nodeSize))
const last = await part('document')
out.deleted = !last.includes('†') && !last.includes('>*<') && last.includes('גשם')
// טקסט ארוך אחרי הציון אינו סימן: הוא מוצג, ונשאר כשההערה נערכת או נמחקת
await open('', '', '', `<w:t>${LONG}</w:t>`)
const shown = () => app.view.state.doc.textBetween(0, app.view.state.doc.content.size, ' ', '').includes(LONG),
  kept = async () => (await part('document')).includes(LONG),
  second = notes()[1].id
out.long = [marks()[1], shown(), await kept()]
type(second, ' ועוד')
out.long.push(shown(), await kept())
const cut = findNote(app.view.state.doc, second)
app.view.dispatch(app.view.state.tr.delete(cut.pos, cut.pos + cut.node.nodeSize))
out.long.push(shown(), await kept())
for (const tab of app.tabs) tab.dirty = false
return out
