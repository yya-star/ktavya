// קבצים: RTF הלוך ושוב וקובץ RTF של תוכנה אחרת, הסבר לקבצים שאי אפשר לפתוח, תבנית Word וטקסט בקידוד הישן, "טקסט מקובץ" במקום
// הסמן (רושם, Word, טקסט, בתוך הערה), ו"שמירה בסוג אחר" עם בחירת מקום
const { docState } = await import('ky/src/ctx/doc.js')
const { runCommand } = await import('ky/src/commands.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { exportDOCX, exportRTF } = await import('ky/src/io/export.js')
const { zipParts } = await import('ky/src/io/docx.js')
const { readRtf } = await import('ky/src/io/rtf/read.js')
const { insertFromFile } = await import('ky/src/ui/insertfile.js')
const { openNoteById, closeNote } = await import('ky/src/editor/notes.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const mk = (n, a) => S.marks[n].create(a)
const t = (s, ...m) => S.text(s, m)
const P = (kids, a = {}) => S.nodes.paragraph.create({ id: newId(), ...a }, kids)
const NOTE = (id, sys, s) => S.nodes.note.create({ id, sys }, t(s))
const li = (...k) => S.nodes.list_item.create(null, k)
const cell = (s, a = {}) => S.nodes.table_cell.create({ colspan: 1, rowspan: 1, ...a }, P([t(s)]))
const row = (...c) => S.nodes.table_row.create(null, c)
const show = n => {
  const marks = n.isText
    ? n.marks.map(m => m.type.name + (Object.values(m.attrs)[0] ? ':' + Object.values(m.attrs)[0] : ''))
    : []
  if (n.isText) return n.text + (marks.length ? '<' + marks.join(',') + '>' : '')
  const a = n.attrs
  const extra = [a.align, a.dir, a.level, a.breakBefore, a.sys].filter(Boolean).join(',')
  return n.type.name + (extra ? '(' + extra + ')' : '') + '[' + n.children.map(show).join('|') + ']'
}
const until = async test => {
  for (let i = 0; i < 120 && !test(); i++) await w(50)
  return test()
}
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const shut = async () => {
  ;[...dlg().querySelectorAll('.dlg-foot .btn')].at(-1).click()
  await w(60)
}

// ---------- RTF ----------
const meta = PL.applyNewDocLayout(M.newDocMeta('קובץ RTF'))
meta.settings.props = { author: 'משה' }
const doc = S.nodes.doc.create(null, [
  S.nodes.heading.create({ id: 'h1', level: 2 }, t('כותרת')),
  P([
    t('רגיל '),
    t('מודגש', mk('bold')),
    t(' ונטוי', mk('italic')),
    t(' {סוגריים} \\ '),
    t('צבע', mk('color', { color: '#cc0000' }), mk('size', { pt: 20 })),
    NOTE('n1', 's4', 'הערת שוליים'),
    t(' גוף ארוך של טקסט כדי שהעיצוב הרגיל יהיה הנפוץ'),
    NOTE('n2', 's5', 'הערת סיום')
  ]),
  P([t('באמצע', mk('underline'))], { align: 'center' }),
  S.nodes.ordered_list.create({ kind: 'heb' }, [
    li(P([t('פריט')]), S.nodes.bullet_list.create(null, [li(P([t('פנימי')]))]))
  ]),
  S.nodes.table.create({ id: 'tb' }, [
    row(cell('א', { rowspan: 2 }), cell('ב'), cell('ג')),
    row(cell('דה', { colspan: 2 }))
  ]),
  S.nodes.page_break.create({ id: 'pb' }),
  P([t('English text 123')], { dir: 'ltr', align: 'left' })
])
const bytesOf = text => Uint8Array.from(text, c => c.charCodeAt(0))
const rtf = exportRTF(doc, meta)
o.ascii = /^[\x00-\x7e]*$/.test(rtf)
const back = readRtf(bytesOf(rtf).buffer)
o.rtf = back.doc.children.map(show)
o.rtfInfo = [back.title, back.props.author]
// קובץ של WordPad: אותיות בקידוד הישן לפי הגופן, גם כשהקובץ מכריז על קידוד אחר
const old =
  "{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0\\fnil\\fcharset177 David;}{\\f1\\fnil\\fcharset0 Arial;}}{\\*\\generator Riched20;}\\viewkind4\\uc1\\pard\\rtlpar\\qr\\f0\\rtlch\\fs28\\'f9\\'ec\\'e5\\'ed\\f1\\ltrch  Hi\\'e9 \\b\\f0\\rtlch\\'f2\\'e5\\'ec\\'ed\\b0\\par\n\\pard\\ltrpar\\f1\\ltrch end\\par}"
o.wordpad = readRtf(bytesOf(old).buffer).doc.children.map(show)
await F.openFile(new File([bytesOf(old)], 'ישן.doc')) // סיומת ‎.doc שבתוכה RTF
o.openedRtf = [docState.meta.title, docState.view.state.doc.childCount, docState.tab.dirty]

// ---------- קבצים אחרים ----------
const OLE = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
o.advice = []
const tabs = docState.tabs.length
for (const [bytes, name] of [
  [OLE, 'ישן.doc'],
  [OLE, 'מוצפן.docx'],
  [new Uint8Array([80, 75, 3, 4]), 'א.odt'],
  ['%PDF-1.7', 'א.pdf'],
  [new Uint8Array([80, 75, 3, 4]), 'א.docm']
]) {
  await F.openFile(new File([bytes], name))
  o.advice.push([name, dlg().querySelector('h2').textContent])
  await shut()
}
o.noTabs = docState.tabs.length === tabs
await F.openFile(new File([new Uint8Array([0xf9, 0xec, 0xe5, 0xed])], 'ישן.txt'))
o.oldText = docState.view.state.doc.textContent
{
  const blob = exportDOCX(doc, meta, { modes: { s4: 'footnote', s5: 'endnote' }, template: true }).blob
  // כמו תבנית שנשמרה ב־Word: בלי ההגדרות של רושם
  const { zipSync } = await import('fflate')
  const read = zipParts(await blob.arrayBuffer())
  const files = {}
  for (const n of read.names()) if (!n.startsWith('customXml/')) files[n] = await read(n, true)
  await F.openFile(new File([zipSync(files)], 'תבנית.dotx'))
  await w(300)
  const pack = zipParts(Uint8Array.from(atob(docState.tab.wordPkg.b64), c => c.charCodeAt(0)).buffer)
  const types = new TextDecoder().decode(await pack('[Content_Types].xml', true))
  o.template = [!!docState.meta.word, docState.tab.handle, docState.tab.wordFile, /template\.main/.test(types)]
}

// ---------- טקסט מקובץ ----------
const target = PL.applyNewDocLayout(M.newDocMeta('יעד'))
F.addTab(F.makeTab(S.nodes.doc.create(null, [P([t('לפני אחרי'), NOTE('t1', 's4', 'הערה קיימת')]), P()]), target))
await w(400)
const view = docState.view
const put = pos => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)))
const all = () => view.state.doc.children.map(show)
put(6)
await insertFromFile(new File(['אחת\n\nשתיים'], 'טקסט.txt'))
o.text = all()
undo(view.state, view.dispatch)
o.undo = all()
// חיבור רושם עם סוג הערה שאין כאן: עובר לסוג באותו תפקיד, ומזהים חדשים
const other = M.newDocMeta('מקור')
other.systems = [{ ...other.systems.find(s => s.id === 's4'), id: 'זר', name: 'אחר' }]
const source = F.makeTab(
  S.nodes.doc.create(null, [
    P([t('פסקה מהקובץ'), NOTE('t1', 'זר', 'הערה מהקובץ')]),
    S.nodes.table.create({ id: 'x' }, [row(cell('תא'))])
  ]),
  other
)
put(view.state.doc.content.size - 1)
await insertFromFile(new File([JSON.stringify(ST.serializeTab(source, source.state))], 'מקור.ktav'))
o.ktav = all()
const ids = []
view.state.doc.descendants(n => n.attrs.id && ids.push(n.attrs.id))
o.uniqueIds = new Set(ids).size === ids.length
undo(view.state, view.dispatch)
await insertFromFile(new File([exportDOCX(doc, meta, { modes: { s4: 'footnote', s5: 'endnote' } }).blob], 'א.docx'))
o.docx = all().map(x => x.slice(0, 90))
undo(view.state, view.dispatch)
openNoteById('t1')
await w(250)
await insertFromFile(new File(['שורה\n\nשורה שנייה'], 'ב.txt'))
o.inNote = show(docState.activeInner.innerView.state.doc)
closeNote(docState.activeInner)

// ---------- שמירה בסוג אחר ----------
runCommand('save_type')
await until(() => document.querySelector('.save-types'))
o.types = [...document.querySelectorAll('.save-types [data-type]')].map(b => b.dataset.type)
const saved = []
window.showSaveFilePicker = async opts => ({
  name: opts.suggestedName,
  createWritable: async () => ({
    write: async b =>
      saved.push([opts.suggestedName, Object.values(opts.types[0].accept)[0][0], (await b.text()).slice(0, 6)]),
    close: async () => {}
  })
})
for (const type of ['rtf', 'txt', 'html']) {
  if (!document.querySelector('.save-types')) runCommand('save_type')
  await until(() => document.querySelector('.save-types'))
  document.querySelector(`.save-types [data-type=${type}]`).click()
  await until(() => saved.length && saved.at(-1)[0].endsWith('.' + type))
}
o.picked = saved
let printed = 0
window.print = () => printed++
runCommand('export_pdf')
await until(() => dlg())
o.pdf = dlg().querySelector('h2').textContent
dlg().querySelector('.btn.pri').click()
await until(() => printed)
o.printed = printed
return o
