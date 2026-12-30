// סוגי קו תחתון, שדות של פרטי המסמך, דף השער, חריגים של התיקון האוטומטי: הפעולה, ביטול, שמירה, עימוד, וסבב Word
const { app } = await import('ky/src/ctx.js')
const { events } = await import('ky/src/ctx/events.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { NodeSelection, TextSelection } = await import('prosemirror-state')
const { formatPicture } = await import('ky/src/doc/datepicture.js')
const { refreshXrefs } = await import('ky/src/editor/xref.js')
const { WORD_OFF } = await import('ky/src/word/wordmode/view.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await wait(500)
const v = app.view,
  o = {},
  U = S.marks.underline
const P = (...kids) => S.nodes.paragraph.create({ id: newId() }, kids)
const set = nodes => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, nodes))
const cursor = (a, b = a) => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, a, b)))
const type = text => {
  for (const c of text) {
    const { from, to } = v.state.selection
    if (!v.someProp('handleTextInput', f => f(v, from, to, c))) v.dispatch(v.state.tr.insertText(c))
  }
}
const lines = doc => {
  const out = []
  doc.descendants(n => {
    const m = n.marks.find(x => x.type === U)
    if (n.isText) out.push((m ? (m.attrs.kind || 'single') + (m.attrs.color || '') + ':' : '') + n.text)
  })
  return out
}
const saved = () => parseFile(JSON.stringify(serializeTab(app.tab, v.state))).doc
const docx = async () => {
  const buffer = await exportDOCX(v.state.doc, app.tab.meta, {}).blob.arrayBuffer()
  const xml = new TextDecoder().decode(await zipParts(buffer)('word/document.xml', true))
  return { result: await readDocx(buffer), xml }
}

// ---- קו תחתון: מילים בלבד, קו־נקודה, גלי כפול ----
set([P(S.text('שתי מילים כאן')), P(S.text('קו נקודה')), P(S.text('גלי כפול'))])
cursor(1, 14)
app.view.focus()
const pick = async name => {
  document.querySelector('.ribbon .rb-split:has([data-cmd=mark_underline]) .split-more').click()
  const row = [...document.querySelectorAll('.menu button, .menu [role^=menuitem]')].find(
    b => b.textContent.trim() === name
  )
  row.click()
  await wait(50)
}
await pick('מילים בלבד')
o.words = lines(v.state.doc)
runCommand('undo')
o.wordsUndo = lines(v.state.doc)
runCommand('redo')
const end = v.state.doc.child(0).nodeSize - 1
cursor(end)
type(' חדשה')
o.typed = lines(v.state.doc.child(0))
const at = i => [...Array(i).keys()].reduce((n, k) => n + v.state.doc.child(k).nodeSize, 0)
cursor(at(1) + 1, at(2) - 1)
await pick('קו־נקודה')
cursor(at(2) + 1, at(3) - 1)
await pick('גלי כפול')
v.dispatch(v.state.tr.addMark(at(2) + 1, at(3) - 1, U.create({ kind: 'wavydouble', color: '#8a1c1c' })))
o.kinds = lines(v.state.doc)
o.saved = JSON.stringify(lines(saved())) === JSON.stringify(o.kinds)
const looks = root =>
  [...root.querySelectorAll('u[data-u]')].map(u => {
    const c = getComputedStyle(u)
    return [
      u.dataset.u,
      c.textDecorationStyle,
      c.backgroundImage.startsWith('linear-gradient'),
      u.querySelectorAll('span[style*=wavy]').length
    ]
  })
o.editorLook = looks(v.dom)
// שני מנועי העימוד
const { switchTemplate } = await import('ky/src/doc/model.js')
const measure = document.createElement('div'),
  shown = document.createElement('div')
measure.className = 'measure'
shown.className = 'pv'
document.body.append(measure, shown)
const pages = async engine => {
  const before = app.prefs.layoutEngine,
    meta = structuredClone(app.tab.meta)
  meta.settings.printLayout = false
  switchTemplate(meta, 'regular')
  app.prefs.layoutEngine = engine
  shown.replaceChildren()
  const r = await layoutDocument(v.state.doc, meta, measure, shown, { reuse: {} })
  app.prefs.layoutEngine = before
  for (const p of r.pages) if (p instanceof Element && !shown.contains(p)) shown.append(p)
  return shown
}
for (const engine of ['lines', 'book'])
  o['look_' + engine] = JSON.stringify(looks(await pages(engine))) === JSON.stringify(o.editorLook)
{
  const { result, xml } = await docx()
  o.wordValues = [...new Set([...xml.matchAll(/<w:u [^>]*w:val="(\w+)"/g)].map(m => m[1]))]
  o.wordBack = JSON.stringify(lines(result.doc)) === JSON.stringify(o.kinds)
}

// ---- שדות: ערך, עדכון כשהפרט משתנה, שמירה, עיצוב ו־Word ----
set([P(S.text('שם: ')), P(S.text('סוף'))])
app.tab.meta.title = 'ספר הבדיקות'
app.tab.meta.settings.props = { author: 'פלוני אלמוני' }
cursor(5)
const fieldsOf = doc => {
  const out = []
  doc.descendants(n => {
    if (n.type.name === 'xref') out.push([n.attrs.to, n.attrs.cache, n.marks.map(m => m.type.name).join()])
  })
  return out
}
const today = f => f.map(([to, text, marks]) => [to, /date/.test(to) ? text.length > 6 : text, marks])
runCommand('mark_bold')
for (const id of ['title', 'author', 'file', 'date', 'hdate']) runCommand('field_' + id)
o.fields = today(fieldsOf(v.state.doc))
app.tab.meta.title = 'שם אחר'
refreshXrefs()
o.fieldRenamed = fieldsOf(v.state.doc)[0][1]
o.fieldShown = v.dom.querySelector('.xref').textContent
o.fieldsSaved = JSON.stringify(fieldsOf(saved())) === JSON.stringify(fieldsOf(v.state.doc))
{
  const { result, xml } = await docx()
  o.instr = [...xml.matchAll(/w:instr="([^"]*)"/g)].map(m => m[1].trim())
  o.fieldsBack = today(fieldsOf(result.doc))
  o.fieldPages = []
  for (const engine of ['lines', 'book']) {
    const text = (await pages(engine)).textContent
    o.fieldPages.push(text.includes('שם אחר') && text.includes('פלוני אלמוני'))
  }
}
// בקובץ של תוכנה אחרת: פרט שאינו מה שהשדה הציג נשאר טקסט
const { fieldFromInstr } = await import('ky/src/doc/docfields.js')
o.foreign = [
  [' TITLE ', 'השם', { title: 'השם' }],
  [' TITLE ', 'שם אחר', { title: 'השם' }],
  [' FILENAME \\p ', 'C:\\a.docx', {}],
  [' DATE \\@ "MMMM d, yyyy" ', 'March 3, 2020', {}],
  [' DATE ', '3.3.2020', {}],
  [' DATE \\@ "d MMMM yyyy" ', '3 mars 2020', {}],
  [' DATE \\@ "dddd" ', 'יום שלישי', {}]
].map(([instr, shown, known]) => fieldFromInstr(instr, shown, { own: false, ...known }))
const when = new Date(2026, 1, 5, 9, 7)
o.pictures = [
  ['d.M.yyyy', { dateStyle: 'short' }],
  ['d בMMMM yyyy', { dateStyle: 'long' }],
  ['H:mm', { timeStyle: 'short' }],
  ['d בMMM yyyy, H:mm', { dateStyle: 'medium', timeStyle: 'short' }],
  ['dddd, d בMMMM yyyy', { dateStyle: 'full' }]
].map(
  ([p, opts]) =>
    formatPicture(p, when) === new Intl.DateTimeFormat('he-IL', opts).format(when) || formatPicture(p, when)
)
o.pictureEn = formatPicture("dddd, MMMM d, yy 'at' h:mm am/pm", when, true)
o.pictureCapitals = formatPicture('DD/MM/YYYY', when)
// חלון התאריך: עדכון אוטומטי
cursor(at(1) + 1)
runCommand('insert_datetime')
await wait(150)
document.querySelector('.dlg input[type=checkbox]').click()
document.querySelector('.dlg .btn.pri').click()
await wait(100)
o.liveDate = fieldsOf(v.state.doc.child(1))[0]?.[0]
// שדה שנבחר: החלון נפתח בצורה שלו, גם בתאריך עברי; ושדה שבא במקומו נשאר בעיצוב שלו
set([P(S.text('היום: '))])
cursor(at(1) - 1)
runCommand('mark_italic')
runCommand('field_hdate')
const pickField = () => v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, at(1) - 2)))
pickField()
{
  const { openField } = await import('ky/src/editor/xref.js')
  openField(v, v.state.selection.node, v.state.selection.from)
  await wait(200)
  const dlg = document.querySelector('.dlg')
  o.dateDialog = [dlg.querySelector('input[type=checkbox]').checked, dlg.querySelector('select').value]
  dlg.querySelector('select').value = '1'
  dlg.querySelector('.btn.pri').click()
  await wait(100)
  o.fieldKept = fieldsOf(v.state.doc).map(([to, , marks]) => [to, marks])
}
{
  const { refMenu } = await import('ky/src/ui/refmenu.js')
  o.fieldMenu = refMenu(v, v.dom.querySelector('.xref'))
    .map(item => item.label)
    .filter(Boolean)
}
// חיבור שנשאר פתוח עד למחרת: בהדפסה התאריך של היום
{
  const { services } = await import('ky/src/ctx/services.js')
  const RealDate = Date,
    { print } = window,
    tomorrow = Date.now() + 864e5,
    before = fieldsOf(v.state.doc)[0][1]
  window.print = () => {}
  globalThis.Date = class extends RealDate {
    constructor(...args) {
      args.length ? super(...args) : super(tomorrow)
    }
    static now() {
      return tomorrow
    }
  }
  services.ui.print()
  const after = fieldsOf(v.state.doc)[0][1]
  globalThis.Date = RealDate
  o.printedDate = before !== after && after === formatPicture('d בMMMM yyyy', new Date(tomorrow))
  await wait(2500)
  window.print = print
}

// ---- דף שער: בראש החיבור מכל מקום, אחד בלבד, והסרה ----
set([P(S.text('פתיחה')), P(S.text('אמצע')), P(S.text('סיום'))])
const shape = () => v.state.doc.children.map(n => (n.type.name === 'title_page' ? n.attrs.look : n.textContent))
cursor(at(2) + 2)
runCommand('title_page_plain')
o.cover = shape()
cursor(at(3) + 2)
runCommand('title_page_frame')
o.coverAgain = shape()
runCommand('title_page_dedication')
o.dedication = shape()
cursor(v.state.doc.content.size - 1)
runCommand('cover_remove')
o.coverGone = shape()
runCommand('undo')
o.coverUndo = shape()[0]
runCommand('redo')
o.noCover = runCommand('cover_remove')
// הסמן בדף הקדשה: שער חדש נכנס בראש, וההסרה מסירה את השער ולא את ההקדשה
set([P(S.text('פתיחה')), P(S.text('סיום'))])
cursor(at(1) + 2)
runCommand('title_page_dedication')
runCommand('title_page_gate')
o.coverBesideDedication = shape()
runCommand('title_page_memorial') // הסמן בשער: דף נוסף אחריו
o.pageAfterCover = shape()
runCommand('title_page_blank')
o.pageSwapped = shape()
runCommand('cover_remove')
o.onlyCoverGone = shape()
o.wordOff = ['cover_remove', 'field_title', 'field_date'].map(id => WORD_OFF.has(id))

// ---- Caps Lock וחריגים ----
const T = await import('ky/src/editor/typing/prefs.js')
const E = await import('ky/src/editor/typing/exceptions.js')
const caps = on => {
  const e = new KeyboardEvent('keydown', { key: 'a', modifierCapsLock: on })
  document.dispatchEvent(e)
}
const typed = text => {
  set([P()])
  cursor(1)
  type(text)
  return v.state.doc.textContent
}
caps(true)
o.capsOff = typed('hELLO ')
T.saveTyping({ capsLock: true, caps2: true, sentence: true })
o.caps = [typed('hELLO '), typed('iOS ')]
caps(false)
o.capsNotLocked = typed('An mRNA ')
o.exceptions = [typed('IDs '), typed('THe '), typed('See etc. more '), typed('End. more ')]
E.addException('caps', 'THe')
E.removeException('first', 'etc.')
o.edited = [typed('THe '), typed('See etc. more ')]
T.saveTyping({ capsLock: false, caps2: false, sentence: false, exceptions: {} })
o.inRibbon = ['field_title', 'cover_remove', 'doc_next', 'highlight_pen'].map(id => !!commands.get(id))

// ---- מסמך Word פתוח: בלי עריכה הכול נשמר כמו שהיה, ואחרי עריכה הסוגים החדשים נכתבים ----
{
  const F = await import('ky/src/io/fileops.js')
  const { writeWordDocx } = await import('ky/src/word/wordmode.js')
  const mark = (kind, ...marks) => [U.create({ kind }), ...marks]
  set([
    P(S.text('שתי', mark('words')), S.text(' '), S.text('מילים', mark('words'))),
    P(S.text('קו נקודה', mark('dotdash'))),
    P(S.text('גלי כפול', mark('wavydouble'))),
    P(S.text('רגילה כאן'))
  ])
  const file = await exportDOCX(v.state.doc, app.tab.meta, {}).blob.arrayBuffer()
  const tab = await F.openWord(new File([file], 'lines.docx'))
  await wait(400)
  o.wordMode = lines(v.state.doc)
  const xmlOf = async () => {
    const made = await writeWordDocx(v.state.doc, app.meta, tab.wordPkg)
    const b = made.bytes.slice().buffer
    return { kept: made.report.kept, xml: new TextDecoder().decode(await zipParts(b)('word/document.xml', true)), b }
  }
  const before = new TextDecoder().decode(await zipParts(file)('word/document.xml', true))
  o.wordUntouched = (await xmlOf()).xml.match(/<w:u [^>]*>/g).join() === before.match(/<w:u [^>]*>/g).join()
  cursor(at(3) + 1, at(4) - 1)
  runCommand('mark_bold')
  await pick('מילים בלבד')
  cursor(at(1) + 3)
  type('!')
  const after = await xmlOf()
  o.wordKinds = [...after.xml.matchAll(/<w:u [^>]*w:val="(\w+)"/g)].map(m => m[1])
  const again = await readDocx(after.b, { word: true })
  o.wordAgain = JSON.stringify(lines(again.doc)) === JSON.stringify(lines(v.state.doc)) || lines(again.doc)
}
events.emit('selection')
return o
