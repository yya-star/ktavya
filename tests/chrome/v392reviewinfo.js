// המסמך כקובץ: מאפיינים (חלון, שמירה, core.xml הלוך ושוב), בדיקה לפני שליחה (ספירה, הסרה עם ביטול, עותק נקי),
// וסימון כסופי – אי אפשר לשנות בהקלדה, בפקודה, בביאור או בהגדרות, "עריכה בכל זאת", וגם בקובץ Word
const { docState } = await import('ky/src/ctx/doc.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { editorHooks } = await import('ky/src/ctx/editor.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const O = await import('ky/src/io/fileops/open.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const { openNoteById, closeNote } = await import('ky/src/editor/notes.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const mark = (name, attrs) => S.marks[name].create(attrs)
const t = (s, ...marks) => S.text(s, marks)
const P = (...kids) => S.nodes.paragraph.create({ id: newId() }, kids)
const NOTE = (id, sys, s) => S.nodes.note.create({ id, sys }, t(s))
userPrefs.prefs.authorName = 'רבקה לוי'

const meta = PL.applyNewDocLayout(M.newDocMeta('ספר בדיקה'))
meta.created = '2020-01-02T03:04:05.000Z'
meta.systems.push({ ...meta.systems[0], id: 'q1', role: 'review', name: 'טעון בירור', key: '' })
meta.settings.comments = [
  {
    id: 'c1',
    author: 'דוד',
    date: '',
    text: 'הערה',
    done: false,
    replies: [{ id: 'r1', author: 'שרה', date: '', text: 'כן' }]
  }
]
F.addTab(
  F.makeTab(
    S.nodes.doc.create(null, [
      P(
        t('פתיחה '),
        t('סמויה מעט', mark('hidden')),
        t(' והמשך', mark('comment', { id: 'c1' })),
        NOTE('n1', 's4', 'ביאור')
      ),
      P(t('כל הפסקה', mark('hidden')), t(' הזו', mark('hidden'), mark('bold'))),
      P(t('לברר'), NOTE('n2', 'q1', 'צריך עיון'), t(' את זה'))
    ]),
    meta
  )
)
await w(500)
const view = docState.view
const text = () => {
  const out = []
  docState.view.state.doc.descendants(n => {
    if (n.isTextblock) out.push(n.textContent)
    return !n.isTextblock
  })
  return out
}
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
// פותח חלון וממתין לו
const openDlg = async id => {
  runCommand(id)
  for (let i = 0; i < 40 && !dlg(); i++) await w(50)
}
const press = async label => {
  if (!dlg()) throw new Error('אין חלון: ' + label + ' ' + JSON.stringify(o))
  ;[...dlg().querySelectorAll('.dlg-foot .btn')].find(b => b.textContent === label).click()
  await w(120)
}

// ---------- מאפיינים ----------
await openDlg('doc_props')
o.facts = [...dlg().querySelectorAll('.props-facts dt')].map(x => x.textContent + ': ' + x.nextSibling.textContent)
o.placeholder = dlg().querySelectorAll('.frm input')[1].placeholder
const fill = values => {
  const fields = dlg().querySelectorAll('.frm input, .frm textarea')
  Object.entries(values).forEach(([i, v]) => (fields[i].value = v))
}
fill({ 0: 'שם חדש', 2: 'הלכה', 3: 'שבת, חגים', 5: 'שורה א\nשורה ב' })
await press('אישור')
o.props = [docState.meta.title, docState.meta.settings.props]
const saved = ST.parseFile(JSON.stringify(ST.serializeTab(docState.tab, view.state)))
o.saved = [saved.meta.settings.props, saved.copyOnly]
const docx = async m =>
  exportDOCX(docState.view.state.doc, m, { modes: { s4: 'footnote', q1: 'omit' } }).blob.arrayBuffer()
const core = async bytes => {
  const x = await zipParts(bytes)('docProps/core.xml')
  return Object.fromEntries(
    [...x.children].filter(n => n.localName !== 'modified').map(n => [n.localName, n.textContent])
  )
}
const bytes = await docx(docState.meta)
o.core = await core(bytes)
{
  const back = await readDocx(bytes)
  const m = O.metaFromDocx('x', back)
  o.back = [m.settings.props, m.created]
}
undo(view.state, view.dispatch)
o.undoProps = [docState.meta.title, docState.meta.settings.props || null]
runCommand('redo')

// ---------- בדיקה לפני שליחה ----------
await openDlg('doc_inspect')
const rows = () =>
  [...dlg().querySelectorAll('.inspect-row')].map(
    r => r.querySelector('b').textContent + ': ' + r.querySelector('.inspect-count').textContent
  )
o.found = rows()
await press('ניקוי בעותק חדש')
await w(300)
o.copy = [docState.meta.title, text(), docState.meta.settings.comments || null, docState.meta.settings.props]
o.copyCore = await core(await docx(docState.meta))
F.switchTab(docState.tabs.find(x => x.meta.title === 'שם חדש'))
await w(300)
o.original = text()
await openDlg('doc_inspect')
const names = [...dlg().querySelectorAll('.inspect-row')].at(-1).querySelector('input')
names.checked = false
await press('הסרה מהחיבור הזה')
o.cleaned = [text(), docState.meta.settings.comments || null, docState.meta.settings.props]
undo(view.state, view.dispatch)
o.undone = [text(), docState.meta.settings.comments.length]

// ---------- סימון כסופי ----------
runCommand('doc_final')
await w(100)
o.final = [view.editable, commands.get('doc_final').active(), !!document.querySelector('.alert-bar:not(.hidden)')]
const before = view.state.doc
view.dispatch(view.state.tr.setSelection(TextSelection.create(before, 2, 6)))
view.dispatch(view.state.tr.insertText('שינוי', 2))
runCommand('mark_bold')
runCommand('table')
await w(100)
o.dialogs = document.querySelectorAll('.dlg').length
docState.meta.settings.tabStop = 33
editorHooks.metaChanged()
o.meta = docState.meta.settings.tabStop
openNoteById('n1')
await w(200)
{
  const iv = docState.activeInner?.innerView
  if (iv) iv.dispatch(iv.state.tr.insertText('תוספת', 1))
  o.note = iv ? [iv.editable, iv.state.doc.textContent] : null
  if (docState.activeInner) closeNote(docState.activeInner)
}
o.same = view.state.doc === before || view.state.doc.eq(before)
o.toast = [...document.querySelectorAll('.toast')].at(-1)?.textContent
o.fileFinal = ST.parseFile(JSON.stringify(ST.serializeTab(docState.tab, view.state))).meta.settings.final
const finalBytes = await docx(docState.meta)
o.docxFinal = (await readDocx(finalBytes)).props.final
o.docxOpen = (await readDocx(bytes)).props.final || false
;[...document.querySelectorAll('.alert-bar .btn')].find(b => b.textContent === 'עריכה בכל זאת').click()
await w(100)
o.again = [view.editable, !!document.querySelector('.alert-bar:not(.hidden)')]
view.dispatch(view.state.tr.insertText('שינוי ', 1))
o.edits = text()[0].slice(0, 12)

// ---------- מסמך Word: רק מה שהשתנה נכתב ----------
await O.openWord(new File([finalBytes], 'קובץ.docx'))
await w(400)
o.word = [docState.meta.settings.final, docState.view.editable, docState.meta.settings.props]
const packed = async () =>
  (await writeWordDocx(docState.view.state.doc, docState.meta, docState.tab.wordPkg)).bytes.buffer
o.wordSame = await core(await packed())
runCommand('doc_final')
await openDlg('doc_props')
fill({ 1: 'מחבר חדש', 3: '' })
await press('אישור')
{
  const out = await packed()
  const back = await readDocx(out, { word: true })
  o.wordChanged = [await core(out), back.props.final || false]
}
return o
