// הערות מגיה: מילה שבסמן, תשובות, "טופל", מעבר בין הערות לפי הסדר בחיבור (גם בתוך ביאור), מחיקה מרוכזת, הסתרת הסימון,
// ביטול, שמירה ופתיחה, וקובץ Word – תשובות ומצב "טופל" הלוך ושוב. Ctrl+Alt+M הוא "הערה חדשה" כמו ב־Word, ולא "טעון בירור"
const { docState } = await import('ky/src/ctx/doc.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { runCommand, shortcutMap } = await import('ky/src/commands.js')
const M = await import('ky/src/doc/model.js')
const C = await import('ky/src/doc/comments.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { openNoteById, closeNote } = await import('ky/src/editor/notes.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}

const P = (...kids) => S.nodes.paragraph.create({ id: newId() }, kids)
const t = s => S.text(s)
const noteNode = S.nodes.note.create({ id: 'nq1', sys: 's4' }, t('ביאור קצר על המילה'))
F.addTab(
  F.makeTab(
    S.nodes.doc.create(null, [
      P(t('ראשית דבר כתבנו כאן')),
      P(t('אמצע'), noteNode, t(' הטקסט')),
      P(t('סוף הדברים')),
      P()
    ]),
    PL.applyNewDocLayout(M.newDocMeta('הערות'))
  )
)
await w(500)
userPrefs.prefs.authorName = 'משה כהן'
const view = docState.view
const find = word => {
  let at = null
  view.state.doc.descendants((n, pos) => {
    if (at == null && n.isText && n.text.includes(word)) at = pos + n.text.indexOf(word)
  })
  return at
}
const put = (from, to = from) =>
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)))
const marked = () => {
  const out = []
  view.state.doc.descendants(n => {
    if (n.isText && n.marks.some(m => m.type.name === 'comment')) out.push(n.text)
  })
  return out
}
const marked2 = () => [...docState.view.dom.querySelectorAll('.ky-cmt')].map(e => e.textContent)
// הפקודות נטענות ברגע השימוש, ובמחשב עמוס זה לוקח זמן: מחכים לתוצאה ולא זמן קבוע
const until = async test => {
  for (let i = 0; i < 150 && !test(); i++) await w(20)
  await w(40)
}
const toasted = text => [...document.querySelectorAll('.toast')].some(t => t.textContent.includes(text))
const write = async text => {
  await until(() => document.querySelector('.dlg.cmt-dialog'))
  const box = [...document.querySelectorAll('.dlg.cmt-dialog')].at(-1)
  if (!box) return 'אין חלון: ' + (document.querySelector('.toast')?.textContent || '')
  box.querySelector('textarea').value = text
  box.querySelector('.btn.pri').click()
  await until(() => !document.querySelector('.dlg.cmt-dialog'))
}
const list = () => C.commentsOf(docState.meta)
const texts = () =>
  list().map(c => c.text + (c.done ? ' ✓' : '') + (c.replies ? ' ← ' + c.replies.map(r => r.text) : ''))

// ---------- הוספה ----------
o.key = [shortcutMap()['Mod-Alt-m'], Object.values(shortcutMap()).includes('query')]
put(find('הדברים') + 3)
runCommand('comment_add')
await write('על הסוף')
o.word = marked()
put(find('ראשית'), find('ראשית') + 9)
runCommand('comment_add')
await write('על ההתחלה')
o.range = marked()
o.undo = (undo(view.state, view.dispatch), [marked(), texts()])
runCommand('redo')
o.redo = [marked(), texts()]
// בין מילים, ובפסקה ריקה – אין על מה להעיר
put(view.state.doc.content.size - 1)
runCommand('comment_add')
await until(() => toasted('סמנו את הטקסט'))
o.nothing = [!!document.querySelector('.dlg.cmt-dialog'), list().length]
// בתוך ביאור פתוח
openNoteById('nq1')
await w(200)
{
  const iv = docState.activeInner.innerView
  iv.dispatch(iv.state.tr.setSelection(TextSelection.create(iv.state.doc, 7)))
  iv.focus()
  runCommand('comment_add')
  await write('בתוך הביאור')
  o.inNote = marked()
  closeNote(docState.activeInner)
}

// ---------- הסדר, המעבר, התשובות ----------
o.created = texts()
o.ordered = C.orderedComments(view.state.doc, docState.meta).map(x => x.comment.text)
put(1)
const where = () => {
  const v = docState.activeView()
  const { from, to } = v.state.selection
  return (v === view ? '' : 'בביאור: ') + v.state.doc.textBetween(from, to)
}
const steps = async (id, times) => {
  const out = []
  for (let i = 0; i < times; i++) {
    const was = where()
    runCommand(id)
    await until(() => where() !== was && !/(^|: )$/.test(where()))
    out.push(where())
  }
  return out
}
o.next = await steps('comment_next', 4)
o.prev = await steps('comment_prev', 3)
if (docState.activeInner) closeNote(docState.activeInner)
put(find('ראשית') + 2)
runCommand('comment_reply')
await write('תיקנתי')
runCommand('comment_reply')
await write('תודה')
runCommand('comment_done')
await until(() => list().some(c => c.done))
o.thread = texts()
const firstReply = list().find(c => c.replies).replies[0]
o.replyBy = [firstReply.author, !!Date.parse(firstReply.date)]

// ---------- החלונית ----------
runCommand('comment_list')
await w(500)
const pane = () =>
  [...document.querySelectorAll('.cmt-row')].map(r => ({
    done: r.classList.contains('done'),
    quote: r.querySelector('.cmt-quote').textContent,
    lines: [...r.querySelectorAll('.cmt-text')].map(x => x.textContent)
  }))
o.pane = pane()
document.querySelector('.cmt-showdone input').click()
await w(60)
o.paneAll = pane()
const color = i => getComputedStyle(view.dom.querySelectorAll('.ky-cmt')[i]).backgroundColor
o.colors = { done: color(0), open: color(1) }
runCommand('comment_marks')
o.hidden = color(1)
runCommand('comment_marks')
o.shown = color(1)
// תשובה מתוך החלונית
{
  const row = [...document.querySelectorAll('.cmt-row')].at(-1)
  row.querySelector('.cmt-actions .btn').click()
  const box = row.querySelector('textarea')
  box.value = 'תשובה מהחלונית'
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }))
  await w(60)
  o.paneReply = texts()
}

// ---------- שמירה, Word, מחיקה ----------
const saved = ST.parseFile(JSON.stringify(ST.serializeTab(docState.tab, view.state)))
o.saved = [
  JSON.stringify(saved.meta.settings.comments) === JSON.stringify(list()),
  saved.doc.eq(view.state.doc),
  saved.copyOnly
]
const flat = cs => cs.map(c => [c.text, c.done, c.author, (c.replies || []).map(r => [r.author, r.text])])
const blob = exportDOCX(view.state.doc, docState.meta, { modes: { s4: 'footnote' } }).blob
const bytes = await blob.arrayBuffer()
const back = await readDocx(bytes)
o.word_ids = back.comments.every(c => list().some(x => x.id === c.id))
o.docx = flat(back.comments)
// כמו קובץ שנשמר ב־Word: בלי ההגדרות של רושם, ורק מה שכתוב בחלקי ההערות
{
  const read = zipParts(bytes)
  const { zipSync } = await import('fflate')
  const files = {}
  for (const name of read.names()) if (!name.startsWith('customXml/')) files[name] = await read(name, true)
  const foreign = await readDocx(zipSync(files).buffer)
  o.foreign = flat(foreign.comments)
  const ex = await read('word/commentsExtended.xml')
  o.parts = [ex.children.length, (await read('word/comments.xml')).children.length]
  const body = await read('word/document.xml')
  o.refs = body.getElementsByTagNameNS('*', 'commentReference').length
}
// מסמך Word: ההערות מוצגות, והקובץ שנשמר אחרי עריכה של הטקסט שומר אותן. עריכת ההערות עצמן – v429wordcomments
{
  const read = zipParts(bytes)
  const { zipSync } = await import('fflate')
  const { writeWordDocx } = await import('ky/src/word/wordmode.js')
  const { openWord } = await import('ky/src/io/fileops/open.js')
  const files = {}
  for (const name of read.names()) if (!name.startsWith('customXml/')) files[name] = await read(name, true)
  const tab = docState.tab
  await openWord(new File([zipSync(files)], 'מוער.docx'))
  await w(500)
  const save = () => writeWordDocx(docState.view.state.doc, docState.meta, docState.tab.wordPkg)
  const refs = async out => {
    const parts = zipParts(out.bytes.buffer)
    const body = new TextDecoder().decode(await parts('word/document.xml', true))
    const old = new TextDecoder().decode(files['word/document.xml'])
    const marks = x => x.match(/<w:comment\w+ w:id="\d+"\/>/g).join('')
    return [
      out.report.rewritten,
      marks(body) === marks(old),
      /ktc/.test(body),
      (await parts('word/commentsExtended.xml')).children.length
    ]
  }
  o.wordMode = [texts(), marked2(), await refs(await save())]
  docState.view.dispatch(docState.view.state.tr.insertText('ממש ', 3))
  o.wordEdited = await refs(await save())
  o.wordButtons = [document.querySelectorAll('.cmt-row').length, document.querySelectorAll('.cmt-actions').length]
  runCommand('comment_add')
  await w(100)
  o.wordAdd = !!document.querySelector('.cmt-dialog')
  document.querySelector('.cmt-dialog .dlg-foot .btn:last-child').click()
  await until(() => !document.querySelector('.dlg'))
  await F.closeTab(docState.tab, { force: true })
  F.switchTab(tab)
  await w(400)
}
const ok = async () => {
  await until(() => document.querySelector('.dlg'))
  o.ask = document.querySelector('.dlg .dlg-body').textContent
  document.querySelector('.dlg .btn.pri').click()
  await until(() => !document.querySelector('.dlg'))
}
runCommand('comment_delete_done')
await ok()
o.leftOpen = [texts(), marked()]
runCommand('comment_delete_all')
await ok()
o.none = [texts(), marked()]
undo(view.state, view.dispatch)
o.undoAll = marked()
put(find('הדברים') + 2)
runCommand('comment_delete')
await until(() => list().length === 1)
o.one = texts()

// ---------- תפריט ההקשר ----------
{
  const at = view.coordsAtPos(find('ביאור') ?? 2)
  const span = view.dom.querySelector('p')
  const r = view.coordsAtPos(3)
  span.dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left, clientY: (r.top + r.bottom) / 2 })
  )
  await w(80)
  o.menu = [...document.querySelectorAll('.menu .mi, .menu button')]
    .map(x => x.textContent)
    .filter(x => /הער/.test(x) && at)
  document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
}
return o
