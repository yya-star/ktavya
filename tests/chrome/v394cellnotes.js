// רשימות בתוך ביאור: הכפתורים והגלריה, Enter ו־Backspace, רמות וערך מספור; שמירה, הדבקה, Word וחזרה, HTML וטקסט,
// העמודים בשלושת המנועים; וקובץ Word שיש בו מספור בתאים ובהערה. במסמך Word – הכול כמו שהיה
const { app } = await import('ky/src/ctx.js')
const C = await import('ky/src/commands.js')
const ST = await import('ky/src/io/storage.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { undo } = await import('prosemirror-history')
const { TextSelection } = await import('prosemirror-state')
const { dispatchPaste } = await import('ky/src/editor/clipread.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { exportText, exportHTML } = await import('ky/src/io/export/text.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { MULTILEVEL, kindLevel } = await import('ky/src/doc/listformat.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { strToU8, zipSync } = await import('fflate')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
await app.file.newDoc('plain')
await w(300)
const N = S.nodes,
  p = (...c) =>
    N.paragraph.create(
      { id: newId() },
      c.filter(Boolean).map(x => (typeof x === 'string' ? S.text(x) : x))
    )
const set = (...nodes) => app.view.dispatch(app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, nodes))
// השורות של ביאור, והתווית של כל פריט בסוגריים מרובעים
const linesOf = note => {
  let s = ''
  note.forEach(c => {
    if (c.isText) s += c.text
    else if (c.type === N.hard_break) s += '\n'
    else if (c.type === N.list_mark) s += '  '.repeat(c.attrs.li.level) + '[' + c.attrs.li.label + ']'
    else s += '{' + c.type.name + '}'
  })
  return s.split('\n')
}
const notesOf = doc => {
  const out = []
  doc.descendants(n => {
    if (n.type === N.note) out.push(linesOf(n))
  })
  return out
}
const lines = () => notesOf(app.view.state.doc)[0]
const inner = () => app.activeInner.innerView
const type = text => {
  const v = inner(),
    { from, to } = v.state.selection
  if (!v.someProp('handleTextInput', f => f(v, from, to, text))) v.dispatch(v.state.tr.insertText(text, from, to))
}
const key = name =>
  inner().dom.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
const caret = (from, to = from) =>
  inner().dispatch(inner().state.tr.setSelection(TextSelection.create(inner().state.doc, from, to)))
// בחירה מתחילת שורה אחת עד סוף שורה אחרת
const pick = (a, b = a) => {
  const at = [0]
  inner().state.doc.forEach((c, off) => c.type === N.hard_break && at.push(off + 1))
  caret(at[a], b === a ? at[a] : (at[b + 1] ?? inner().state.doc.content.size + 1) - 1)
}
const lastToast = () => {
  const t = [...document.querySelectorAll('.toast')].at(-1)
  return t?.firstChild?.textContent || t?.textContent
}

// ---- כתיבה ----
set(p('גוף החיבור'))
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.atEnd(app.view.state.doc)))
C.runCommand('note:s1')
await w(300)
type('פתיחה')
key('Enter')
o.command = C.runCommand('list_num')
await w(150)
o.buttons = [...document.querySelectorAll('.ribbon .om-actions span.om-split')].map(x =>
  [
    x.dataset.actionKind,
    x.firstElementChild.getAttribute('aria-pressed'),
    x.firstElementChild.disabled ? 'כבוי' : ''
  ].join(' ')
)
type('אחד')
key('Enter')
type('שניים')
o.typed = lines()
o.caret = [
  inner().state.doc.eq(app.view.state.doc.nodeAt(app.activeInner.getPos())),
  inner().state.selection.from === inner().state.doc.content.size
]
key('Enter')
C.runCommand('list_sink')
C.applyFormat({ spec: kindLevel('heb-paren', 0) })
type('פנימי')
key('Enter')
type('עוד')
o.levels = lines()
o.around = C.currentList() && (({ level, label, value }) => ({ level, label, value }))(C.currentList())
key('Enter')
key('Enter')
o.stepUp = lines()
type('שלושה')
key('Enter')
key('Enter')
type('סיום')
o.stepOut = lines()
// סמן בתחילת הפריט: Backspace מוריד את המספר, והמספור שאחריו ממשיך
pick(2)
caret(inner().state.selection.from + 1)
key('Backspace')
o.backspace = lines()
await w(700)
undo(app.view.state, app.view.dispatch)
o.undo = lines()
pick(5)
C.setListValue(8)
o.value = lines()
C.runCommand('list_restart')
o.continues = lines()
pick(0, 6)
C.runCommand('list_bullet')
o.bullets = lines()
C.runCommand('list_bullet')
o.none = lines()
// הקלדה לפני המספר נשארת אחריו, ושורות שמתחברות הן פריט אחד
pick(1)
C.runCommand('list_num')
caret(inner().state.selection.from)
type('לפני ')
o.keepFirst = lines()
{
  let at = 0
  inner().state.doc.forEach((c, off, i) => (at ||= c.type === N.hard_break ? off : 0))
  inner().dispatch(inner().state.tr.delete(at, at + 1))
}
o.joined = lines()

// שורה ריקה בסוף ביאור: ההקלדה נכנסת אליה, ולא לשורה שמעליה
caret(inner().state.doc.content.size)
key('Enter')
o.emptyLine = [inner().dom.lastChild.nodeName, inner().dom.lastChild.className]
type('ת')
o.afterBreak = lines().at(-1)

// ---- שמירה, הדבקה וייצוא ----
const sample = () => {
  pick(0, lines().length - 1)
  inner().dispatch(inner().state.tr.deleteSelection())
  for (const [i, t] of ['פתיחה', 'ראשון', 'שני', 'שלישי', 'רביעי'].entries()) {
    if (i) key('Enter')
    type(t)
  }
  pick(1, 4)
  C.applyFormat({ levels: MULTILEVEL[0].levels })
  pick(2, 3)
  C.runCommand('list_sink')
}
sample()
o.sample = lines()
const copy = view => {
  const clipboardData = new DataTransfer()
  view.dom.dispatchEvent(new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }))
  return { html: clipboardData.getData('text/html'), text: clipboardData.getData('text/plain') }
}
pick(1, 4)
const clip = copy(inner())
app.activeInner.close()
await w(100)
{
  const saved = ST.parseFile(JSON.stringify(ST.serializeTab(app.tab, app.view.state)))
  o.saved = [saved.doc.eq(app.view.state.doc), !!saved.copyOnly]
}
const parts = async buffer => {
  const read = zipParts(buffer)
  return async name => new TextDecoder().decode(await read(name, true))
}
{
  const meta = JSON.parse(JSON.stringify(app.meta)),
    { blob } = exportDOCX(app.view.state.doc, meta, { modes: { s1: 'footnote' } }),
    buffer = await blob.arrayBuffer(),
    xml = await (await parts(buffer))('word/footnotes.xml')
  o.footnote = xml
    .match(/<w:footnote w:id="1">.*?<\/w:footnote>/)[0]
    .match(/<w:p>.*?<\/w:p>/g)
    .map(x =>
      [
        x
          .match(/<w:numPr>.*?<\/w:numPr>/)?.[0]
          .match(/\d+/g)
          .join(':') || '',
        x.replace(/<[^>]+>/g, '').trim()
      ].join(' ')
    )
  o.docxBack = notesOf((await readDocx(buffer)).doc)
  const inline = exportDOCX(app.view.state.doc, meta, { modes: { s1: 'inline' } })
  o.inlineBack = (await readDocx(await inline.blob.arrayBuffer())).doc.textContent
}
o.text = exportText(app.view.state.doc, app.meta).split('\n').filter(Boolean)
o.html = new DOMParser()
  .parseFromString(exportHTML(app.view.state.doc, app.meta), 'text/html')
  .querySelector('section.notes p')
  .innerHTML.replace(/ data-li="[^"]*"/g, '')
  .replace(/#r-[^"]+/, '#r')
// מהביאור לגוף: המספרים נעשים טקסט. ומרשימה בגוף לביאור: המספרים נשארים מספור
app.view.dispatch(app.view.state.tr.insert(app.view.state.doc.content.size, p('')))
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.atEnd(app.view.state.doc)))
dispatchPaste(app.view, clip)
o.toBody = []
app.view.state.doc.lastChild.forEach(c => o.toBody.push(c.isText ? c.text : c.type.name))

// ביאור עם רשימה שמועתק עם הגוף שומר עליה; במסמך Word המספרים של תא ושל ביאור נעשים טקסט
{
  const { forNote } = await import('ky/src/editor/pastecells.js')
  const { docState } = await import('ky/src/ctx/doc.js')
  const cell = N.table_cell.create(
    null,
    N.paragraph.create({ li: { level: 0, kind: 'heb', label: 'א.' } }, S.text('בתא'))
  )
  const slice = N.doc
    .create(null, [app.view.state.doc.firstChild, N.table.create(null, N.table_row.create(null, cell))])
    .slice(0)
  const view = { state: { doc: app.view.state.doc } }
  const seen = () => {
    const { content } = forNote(slice, view)
    return [
      notesOf(content)[0].slice(1, 3),
      content.child(1).textContent,
      content.child(1).firstChild.firstChild.firstChild.attrs.li?.label
    ]
  }
  o.withBody = seen()
  docState.meta.word = {}
  o.inWord = seen()
  delete docState.meta.word
}

// ---- מעקב אחר שינויים בביאור ----
{
  const { openNoteById } = await import('ky/src/editor/notes.js')
  let id = null
  app.view.state.doc.descendants(n => void (id ??= n.type === N.note ? n.attrs.id : null))
  C.runCommand('track_changes')
  openNoteById(id)
  await w(300)
  pick(2)
  C.runCommand('list_sink')
  C.setListValue(5)
  o.trackedLevel = lines()
  pick(1)
  caret(inner().state.selection.from + 1)
  key('Backspace')
  const { resolvedDoc } = await import('ky/src/editor/track/resolve.js')
  o.trackedOff = [lines(), notesOf(resolvedDoc(app.view.state.doc))[0]]
  C.runCommand('change_accept_all')
  o.trackedAccepted = lines()
  C.runCommand('track_changes')
  app.activeInner?.close?.()
  await w(100)
}

// ---- העמודים ----
const host = document.createElement('div'),
  out = document.createElement('div')
host.style.cssText = 'position:absolute;left:-30000px;top:0'
out.style.cssText = 'position:absolute;left:0;top:0;z-index:-1'
document.body.append(host, out)
const was = app.prefs.layoutEngine
for (const name of ['lines', 'book', 'classic']) {
  const meta = JSON.parse(JSON.stringify(app.meta))
  if (name === 'classic') meta.layout.body.engine = 'classic'
  app.prefs.layoutEngine = name === 'lines' ? 'lines' : 'book'
  out.replaceChildren()
  const r = await layoutDocument(app.view.state.doc, meta, host, out, {})
  r.pages.forEach((_, i) => r.draw?.(i))
  await w(50)
  // כל פריט בשורה משלו (הביאור יכול להתחלק לשני טורים)
  const marks = [...out.querySelectorAll('.fl-mark')],
    places = marks.map(m => {
      const box = m.getBoundingClientRect(),
        col = box.left > m.closest('.page').getBoundingClientRect().left + 400
      return col + ':' + Math.round(box.top)
    })
  o[name] = [r.engine || name, marks.map(m => m.textContent.trim()).join('|'), new Set(places).size === marks.length]
}
app.prefs.layoutEngine = was
host.remove()
out.remove()

// ---- קובץ של Word: מספור בעמודה של תאים, הזחה של הפסקה עצמה, תבליט ומספור בהערה ----
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
  head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  lvl = (l, fmt, text, start = 720 * (l + 1)) =>
    `<w:lvl w:ilvl="${l}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${start}" w:hanging="360"/></w:pPr></w:lvl>`,
  wp = (text, num, extra = '') =>
    `<w:p><w:pPr>${num ? `<w:numPr><w:ilvl w:val="${num[1]}"/><w:numId w:val="${num[0]}"/></w:numPr>` : ''}<w:bidi/>${extra}</w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`,
  tc = (...paras) => `<w:tc><w:tcPr><w:tcW w:w="4000" w:type="dxa"/></w:tcPr>${paras.join('')}</w:tc>`,
  tr = (...cells) => `<w:tr>${cells.join('')}</w:tr>`
const file = zipSync({
  '[Content_Types].xml': strToU8(
    `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/></Types>`
  ),
  '_rels/.rels': strToU8(
    `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/_rels/document.xml.rels': strToU8(
    `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/></Relationships>`
  ),
  'word/numbering.xml': strToU8(
    `${head}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${lvl(0, 'decimal', '%1.')}${lvl(1, 'hebrew1', '%2.')}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="multilevel"/>${lvl(0, 'decimal', '%1', 400)}${lvl(1, 'decimal', '%1.%2', 900)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num><w:num w:numId="3"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num></w:numbering>`
  ),
  'word/footnotes.xml': strToU8(
    `${head}<w:footnotes ${W}><w:footnote w:id="1">${wp('פתיחה')}${wp('ראשון', [3, 0])}${wp('שני', [3, 0])}</w:footnote></w:footnotes>`
  ),
  'word/document.xml': strToU8(
    `${head}<w:document ${W}><w:body><w:p><w:pPr><w:bidi/></w:pPr><w:r><w:t>גוף</w:t></w:r><w:r><w:footnoteReference w:id="1"/></w:r></w:p><w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="4000"/><w:gridCol w:w="4000"/></w:tblGrid>${tr(tc(wp('שורה', [1, 0])), tc(wp('סעיף', [2, 0]), wp('תת־סעיף', [2, 1]), wp('שוב', [2, 1])))}${tr(tc(wp('שורה', [1, 0]), wp('אות', [1, 1])), tc(wp('המשך', [2, 0]), wp('רגיל'), wp('אחרי', [2, 0])))}${tr(tc(wp('שורה', [1, 0], '<w:ind w:left="300" w:hanging="300"/>')), tc(wp('חדש', [3, 0])))}</w:tbl>${wp('סוף')}<w:sectPr/></w:body></w:document>`
  )
})
const cellsOf = doc => {
  const out = []
  doc.descendants(n => {
    if (!/^table_(cell|header)$/.test(n.type.name)) return
    out.push(
      n.children
        .map(x => (x.attrs.li ? '  '.repeat(x.attrs.li.level) + x.attrs.li.label + ' ' : '') + x.textContent)
        .join(' / ')
    )
  })
  return out
}
{
  const { doc } = await readDocx(file.buffer)
  o.wordCells = cellsOf(doc)
  o.wordNote = notesOf(doc)
  const items = []
  doc.descendants(n => {
    if (n.isTextblock && n.attrs.li)
      items.push(
        [
          n.attrs.li.kind || n.attrs.li.levels.length,
          n.attrs.li.start ?? (n.attrs.li.flow ? 'עמודה' : n.attrs.li.cont ? 'ממשיך' : ''),
          n.attrs.indent
        ].join()
      )
  })
  o.wordItems = items
  // ושוב אל Word וחזרה
  const again = await readDocx(await exportDOCX(doc, app.meta).blob.arrayBuffer())
  o.wordAgain = JSON.stringify(cellsOf(again.doc)) === JSON.stringify(o.wordCells)
}

// ---- מה שנמצא בבדיקה: מעבר בין שורות, הדבקה מביאור לביאור, עיצוב הסימן, סוגריים, ומעקב שיוצא ל־Word ----
{
  const { DOMParser: Parser, DOMSerializer } = await import('prosemirror-model')
  const { notesToBrackets } = await import('ky/src/editor/notes/brackets.js')
  const { changesIn } = await import('ky/src/editor/track/list.js')
  set(p('גוף'))
  app.view.dispatch(app.view.state.tr.setSelection(TextSelection.atEnd(app.view.state.doc)))
  C.runCommand('note:s1')
  await w(300)
  C.runCommand('list_num')
  for (const [i, t] of ['אחד', 'שתים', 'שלוש'].entries()) {
    if (i) key('Enter')
    type(t)
  }
  await w(300)
  // חץ למעלה מהשורה האחרונה נשאר בביאור, ומהראשונה יוצא לגוף
  o.arrowStays = (key('ArrowUp'), !!app.activeInner)
  // Shift+Enter: שורה בלי מספר, והמספור שאחריה ממשיך
  pick(1)
  caret(inner().state.selection.from + 5)
  inner().dom.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true })
  )
  type('המשך')
  o.lineBreak = lines()
  // העתקה של שורות מתוך ביאור והדבקה בו
  pick(0, 1)
  const own = copy(inner())
  caret(inner().state.doc.content.size)
  key('Enter')
  dispatchPaste(inner(), own)
  o.noteToNote = lines()
  // ההקלדה בפריט הבא ממשיכה באותו עיצוב
  inner().dispatch(inner().state.tr.setStoredMarks([S.marks.bold.create()]))
  type(' עבה')
  key('Enter')
  type('גם')
  o.boldNext = inner().state.doc.lastChild.marks.map(m => m.type.name)
  // הסימן עצמו נקרא מהדף בלי עיצוב, וערך זר אינו מפיל את התצוגה
  const seen = li => {
    const div = document.createElement('div')
    div.append(DOMSerializer.fromSchema(S).serializeNode(N.list_mark.create({ li })))
    const back = Parser.fromSchema(S).parseSlice(div).content.firstChild
    return [div.textContent.trim(), back?.type.name, back?.marks.length]
  }
  o.bareMark = [
    seen({ level: 0, levels: [{ fmt: 'decimal', text: '%1)', color: '#aa0000' }], label: '1)' }),
    seen(null)
  ]
  app.activeInner.close()
  await w(700)
  notesToBrackets('round', 's1')
  o.brackets = app.view.state.doc.firstChild.children.map(c => (c.isText ? c.text : c.type.name)).join('')
  undo(app.view.state, app.view.dispatch)
  await w(700)

  // מספר, שורה ומעבר שורה שנמחקו או נוספו במעקב
  const { openNoteById } = await import('ky/src/editor/notes.js')
  openNoteById(app.view.state.doc.firstChild.lastChild.attrs.id)
  await w(300)
  inner().dispatch(inner().state.tr.replaceWith(0, inner().state.doc.content.size, S.text('אחד')))
  pick(0)
  C.runCommand('list_num')
  caret(inner().state.doc.content.size)
  for (const t of ['שתים', 'שלוש']) {
    key('Enter')
    type(t)
  }
  C.runCommand('track_changes')
  pick(1)
  caret(inner().state.selection.from + 1)
  key('Backspace')
  caret(inner().state.doc.content.size)
  key('Enter')
  type('נוסף')
  C.runCommand('track_changes')
  o.trackedChanges = changesIn(app.view.state.doc).map(c => [c.kind, c.text])
  const { blob } = exportDOCX(app.view.state.doc, app.meta, { modes: { s1: 'footnote' } }),
    back = (await readDocx(await blob.arrayBuffer())).doc
  o.trackedDocx = [notesOf(back), changesIn(back).map(c => [c.kind, c.text])]
}
return o
