// מסמך Word: הצללת תווים נקראת כצבע רקע ונכתבת חזרה באותו צבע, ומה שהעורך לא מציג (דוגמה, מרקר שחור) נשאר כמו במקור.
// גם: מסמך שלא נערך לא משתנה, וניקוי עיצוב, מברשת, צעד אחד והדבקה נשמרים בקובץ
const { app } = await import('ky/src/ctx.js')
const { runCommand, setMarkAttr } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const F = await import('ky/src/io/fileops.js')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { dispatchPaste } = await import('ky/src/editor/clipread.js')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const { zipSync, strToU8 } = await import('fflate')
const wait = ms => new Promise(r => setTimeout(r, ms))
const text = new TextDecoder(),
  o = {}
const src = Uint8Array.from(atob(window.FIX['pydocx.docx']), c => c.charCodeAt(0))
const r = (t, props = '') => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t>${t}</w:t></w:r>`
const shd = (fill, val = 'clear') => `<w:shd w:val="${val}" w:color="auto" w:fill="${fill}"/>`
const lines = [
  r('הצללה', shd('A1B2C3')),
  r('מרקר', '<w:highlight w:val="darkBlue"/>'),
  r('שניהם', '<w:highlight w:val="green"/>' + shd('A1B2C3')),
  r('שחור', '<w:highlight w:val="black"/>'),
  r('דוגמה', shd('FFCC00', 'pct20')),
  r('לבן', shd('FFFFFF')),
  r('רגיל'),
  r('plain')
]
const body = lines.map(x => `<w:p>${x}</w:p>`).join('')
const read = zipParts(src.buffer.slice(0)),
  files = {}
for (const name of read.names()) if (!name.endsWith('/')) files[name] = await read(name, true)
const old = text.decode(files['word/document.xml'])
files['word/document.xml'] = strToU8(
  old.slice(0, old.indexOf('<w:body>') + 8) + body + old.slice(old.lastIndexOf('<w:sectPr'))
)
const bytes = zipSync(files)
const open = async () => {
  const tab = await F.openWord(new File([bytes], 'colors.docx'))
  await wait(700)
  return tab
}
const save = async tab => {
  const made = await writeWordDocx(app.view.state.doc, app.meta, tab.wordPkg)
  const b = made.bytes.buffer.slice(made.bytes.byteOffset, made.bytes.byteOffset + made.bytes.byteLength)
  return { bytes: made.bytes, xml: await zipParts(b)('word/document.xml'), kept: made.report.kept }
}
// המאפיינים של כל ריצה, לפי הפסקה
const props = xml =>
  [...xml.getElementsByTagNameNS('*', 'p')].slice(0, lines.length).map(p =>
    [...p.getElementsByTagNameNS('*', 'r')]
      .map(run =>
        [...(run.getElementsByTagNameNS('*', 'rPr')[0]?.children || [])]
          .filter(x => !['rtl', 'bCs', 'szCs', 'rFonts'].includes(x.localName))
          .map(x => x.localName + ':' + (x.getAttribute('w:fill') || x.getAttribute('w:val') || ''))
          .join(' ')
      )
      .join(' | ')
  )
const at = n => {
  let pos = 1
  for (let i = 0; i < n; i++) pos += app.view.state.doc.child(i).nodeSize
  return pos
}
const select = (n, a = 0, b = app.view.state.doc.child(n).content.size) => {
  const v = app.view
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at(n) + a, at(n) + b)))
}
const colors = () =>
  app.view.state.doc.content
    .toJSON()
    .slice(0, lines.length)
    .map(n => (n.content || []).flatMap(x => (x.marks || []).map(m => m.attrs?.color || m.type)).join())

let tab = await open()
o.read = colors()
o.shown = getComputedStyle(app.view.dom.querySelector('[data-tshade]')).backgroundColor
const untouched = await save(tab)
o.untouched = [untouched.kept >= lines.length, props(untouched.xml).join() === props((await save(tab)).xml).join()]
// הדגשה לא משנה את הרקע
const bold = async () => {
  for (let i = 0; i < 6; i++) {
    select(i)
    runCommand('mark_bold')
  }
  return props((await save(tab)).xml).slice(0, 6)
}
o.bold = await bold()
// טיוטה שנשמרה לפני שהצללת תווים נקראה: אין בה סימון, וההצללה נשמרת
tab = await open()
delete tab.wordPkg.runShade
select(0)
app.view.dispatch(app.view.state.tr.removeMark(at(0), at(0) + 5, S.marks.textshade))
runCommand('mark_bold')
o.oldDraft = props((await save(tab)).xml)[0]
// החלפת הצבע והסרתו
tab = await open()
select(0)
setMarkAttr(S.marks.highlight, { color: '#e8e0d0' })
select(1)
runCommand('clear_chars')
select(2)
runCommand('clear_format')
select(6)
setMarkAttr(S.marks.color, { color: 'rgb(138, 28, 28)' })
select(7)
for (const id of ['underline_double', 'caps_small', 'case_upper']) runCommand(id)
const edited = await save(tab)
o.edited = props(edited.xml)
o.caseText = edited.xml.getElementsByTagNameNS('*', 'p')[7].textContent
// מברשת והדבקה בתוך המסמך
select(0)
runCommand('format_copy')
select(5)
runCommand('format_paste')
select(0)
const clipboardData = new DataTransfer()
app.view.dom.dispatchEvent(new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }))
select(6, 0, 2)
dispatchPaste(app.view, { html: clipboardData.getData('text/html'), text: clipboardData.getData('text/plain') })
const last = await save(tab)
o.painted = props(last.xml).slice(5, 7)
undo(app.view.state, app.view.dispatch)
// פתיחה מחדש של הקובץ שנשמר
await F.openWord(new File([last.bytes], 'again.docx'))
await wait(700)
o.again = colors()
return o
