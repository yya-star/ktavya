// רשימות בחיבור רושם: תבניות תבליט ומספור, רשימה מרובת רמות, ערך מספור, המשך, כניסות, ולחיצה על בחירה מעורבת.
// כל פעולה – צעד ביטול אחד; הכול נשמר ב־.ktav ובהעתקה, ויוצא ל־Word וחוזר ממנו
const { app } = await import('ky/src/ctx.js')
const C = await import('ky/src/commands.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { undo } = await import('prosemirror-history')
const { TextSelection } = await import('prosemirror-state')
const { DOMParser: PMParser } = await import('prosemirror-model')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { exportText, exportHTML } = await import('ky/src/io/export/text.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { resolveLists } = await import('ky/src/doc/listlabels.js')
const { MULTILEVEL, kindLevel } = await import('ky/src/doc/listformat.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
await app.file.newDoc('plain')
await w(300)
const p = t => S.nodes.paragraph.create({ id: newId() }, t ? S.text(t) : null),
  head = t => S.nodes.heading.create({ id: newId(), level: 2 }, S.text(t))
const set = (...nodes) => {
  const v = app.view
  v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, nodes))
}
// בחירה לפי הטקסט: מתחילת הפסקה הראשונה ועד סוף השנייה
const closeHistory = tr => tr.setMeta('closeHistory$', true)
const at = text => {
  let pos = null
  app.view.state.doc.descendants((n, q) => {
    if (n.isTextblock && n.textContent.startsWith(text)) pos ??= q + 1
  })
  return pos
}
const pick = (a, b) => {
  const { doc } = app.view.state
  const from = at(a)
  const to = b ? at(b) + doc.resolve(at(b)).parent.content.size : from
  app.view.dispatch(closeHistory(app.view.state.tr.setSelection(TextSelection.create(doc, from, to))))
}
// השורות כמו שהן נראות: הזחה לפי העומק, התווית והטקסט
const rowsOf = doc => {
  const { items } = resolveLists(doc),
    out = []
  doc.descendants((n, q) => {
    if (!n.isTextblock) return
    const li = items.filter(i => i.pos === q - 1)[0]
    out.push(
      (li ? '  '.repeat(li.list.depth) + li.label + ' ' : n.type.name === 'heading' ? '# ' : '| ') + n.textContent
    )
  })
  return out
}
const rows = () => rowsOf(app.view.state.doc)
const back = () => {
  undo(app.view.state, app.view.dispatch)
  return rows()
}
const abc = () => set(p('אחד'), p('שניים'), p('שלושה'), p('ארבעה'))
const toasts = () => [...document.querySelectorAll('.toast')].map(t => t.firstChild?.textContent || t.textContent)
const lastToast = () => toasts().at(-1)

// ---- לחיצה על הכפתור ----
abc()
pick('אחד', 'שלושה')
C.runCommand('list_num')
o.several = rows()
o.selectionKept =
  app.view.state.selection.$from.parent.textContent + '–' + app.view.state.selection.$to.parent.textContent
o.undoOnce = back()
pick('אחד', 'שלושה')
C.runCommand('list_num')
pick('ארבעה')
C.runCommand('list_num')
o.joinsBefore = [rows(), app.view.state.doc.childCount]
pick('שניים')
C.runCommand('list_num')
o.offInMiddle = rows()
pick('אחד', 'ארבעה')
C.runCommand('list_bullet')
o.mixed = rows()
C.runCommand('list_bullet')
o.off = rows()
C.applyFormat({ spec: { fmt: 'bullet', text: '✓' } })
o.custom = [rows(), app.view.state.doc.firstChild.type.name]
C.runCommand('list_bullet')
o.customOff = rows()
set(head('כותרת'), p('אחד'), p('שניים'))
pick('כותרת')
o.heading = [C.runCommand('list_num'), lastToast(), rows()]
pick('כותרת', 'שניים')
C.runCommand('list_num')
o.headingStays = rows()
// חלק מרשימה: רק מה שסומן מקבל את התבנית, והשאר ממשיך
abc()
pick('אחד', 'ארבעה')
C.runCommand('list_num')
pick('שניים', 'שלושה')
C.applyFormat({ spec: kindLevel('alpha', 0) })
o.part = rows()

// ---- תא וביאור: פריט בלי עטיפה של רשימה (v394cells, v394cellnotes) ----
const cell = S.nodes.table_cell.create(null, p('תא'))
set(p('לפני'), S.nodes.table.create({ id: newId() }, S.nodes.table_row.create(null, cell)), p('אחרי'))
pick('תא')
o.cell = [C.runCommand('list_bullet'), app.view.state.doc.child(1).firstChild.firstChild.firstChild.attrs.li]
set(p('גוף'))
pick('גוף')
C.runCommand('note:s1')
await w(400)
o.note = [!!app.activeInner, C.runCommand('list_num'), app.activeInner.node.firstChild?.type.name, rows()]
app.activeInner?.close?.()
app.closeNote?.()
await w(200)

// ---- תבניות מספור ----
const kinds = [
  'decimal-paren',
  'decimal-parens',
  'decimal-dash',
  'heb-parens',
  'upper-alpha',
  'alpha-paren',
  'roman',
  'upper-roman'
]
o.kinds = kinds.map(k => {
  abc()
  pick('אחד', 'ארבעה')
  C.applyFormat({ spec: kindLevel(k, 0) })
  return (
    rows()
      .map(r => r.split(' ')[0])
      .join(' ') +
    ' | ' +
    app.view.state.doc.firstChild.attrs.kind
  )
})
abc()
pick('אחד', 'שלושה')
C.applyFormat({ spec: { fmt: 'hebrew1', text: 'סעיף %1:', color: '#aa0000', size: 14 } })
o.format = [rows(), app.view.state.doc.firstChild.attrs]
delete o.format[1].id

// ---- רשימה מרובת רמות ----
const five = () => set(p('אחד'), p('שניים'), p('שלושה'), p('ארבעה'), p('חמישה'))
// פעולה שבאה מיד אחרי פעולה אחרת מתבטלת לבדה (במסך עובר זמן ביניהן)
const act = f => {
  app.view.dispatch(closeHistory(app.view.state.tr))
  return f()
}
five()
pick('אחד', 'חמישה')
C.applyFormat({ levels: MULTILEVEL[0].levels })
pick('שניים', 'ארבעה')
C.runCommand('list_sink')
pick('שלושה')
C.runCommand('list_sink')
o.legal = rows()
pick('שלושה')
o.current = (({ level, label, value, ruled }) => ({ level, label, value, ruled }))(C.currentList())
o.levels = [...MULTILEVEL].reverse().map(m => {
  C.applyFormat({ levels: m.levels })
  return [m.id, ...rows().map(r => r.split(' ').filter(Boolean)[0])].join(' ')
})
pick('שלושה')
C.applyFormat({ spec: kindLevel('upper-alpha-paren', 0) })
o.oneLevel = [rows(), app.view.state.doc.firstChild.attrs.levels.length]
C.applyFormat({ levels: MULTILEVEL[0].levels })
pick('ארבעה')
C.runCommand('list_lift')
o.lifted = rows()
back()
// ביטול הפריט שמעל: מה שבתוכו נשאר ברשימה ושומר על התבנית
pick('אחד')
C.runCommand('list_none')
o.innerStays = rows()
// תבנית חדשה לרשימה שעומדת ברמה פנימית: היא נשארת ברמה שלה
pick('שניים')
act(() => C.applyFormat({ levels: MULTILEVEL[1].levels }))
o.innerLevels = rows()
back()
back()

// ---- ערך המספור ----
const seven = () => {
  abc()
  pick('אחד', 'ארבעה')
  C.runCommand('list_num')
}
seven()
pick('שלושה')
C.setListValue(7)
o.value = [rows(), app.view.state.doc.childCount]
o.valueUndo = back()
C.setListValue(7)
act(C.continueNumbering)
o.joined = [rows(), app.view.state.doc.childCount]
pick('אחד')
C.setListValue(123)
o.long = rows()
seven()
pick('שלושה')
C.runCommand('list_restart')
o.restart = rows()
// פסקה באמצע, והמשך הרשימה שלפניה
set(p('אחד'), p('שניים'), p('ביניים'), p('שלושה'), p('ארבעה'))
pick('אחד', 'שניים')
C.applyFormat({ spec: kindLevel('heb-parens', 0) })
pick('שלושה', 'ארבעה')
C.runCommand('list_num')
o.continues = [C.runCommand('list_continue'), rows()]
C.runCommand('list_from_one')
o.fromOne = rows()
C.runCommand('list_restart')
o.again = rows()
// סמן בלי סימון: תבנית חדשה חלה על כל הרצף, והמספור לא מתנתק
pick('שלושה')
C.applyFormat({ spec: kindLevel('roman', 0) })
o.chain = rows()
C.applyFormat({ levels: MULTILEVEL[0].levels })
o.chainLevels = rows()
back()
pick('אחד')
o.nothingBefore = [C.runCommand('list_continue'), lastToast()]
pick('ביניים')
o.notList = [C.setListValue(3), lastToast()]
// בתוך רשימה מרובת רמות
five()
pick('אחד', 'חמישה')
C.applyFormat({ levels: MULTILEVEL[0].levels })
pick('שניים', 'ארבעה')
C.runCommand('list_sink')
pick('ארבעה')
C.setListValue(9)
o.innerValue = rows()

// ---- כניסות ----
C.setListIndent({ ind: { start: 1700, hang: 900 }, suff: 'space', jc: 'end' })
o.indent = app.view.state.doc.firstChild.attrs.levels[1]
seven()
C.setListIndent({ ind: { start: 1000, hang: 800 } })
o.plainIndent = app.view.state.doc.firstChild.attrs.levels

// ---- שמירה, העתקה, ייצוא וייבוא ----
const legalDoc = () => {
  set(p('אחד'), p('שניים'), p('שלושה'), p('ארבעה'), p('חמישה'), p('ביניים'), p('שישה'), p('שבעה'), p('שמונה'))
  pick('אחד', 'חמישה')
  C.applyFormat({ levels: MULTILEVEL[3].levels })
  pick('שניים', 'ארבעה')
  C.runCommand('list_sink')
  pick('שלושה')
  C.runCommand('list_sink')
  pick('שישה', 'שמונה')
  C.runCommand('list_num')
  C.runCommand('list_continue')
  pick('שמונה')
  C.setListValue(20)
}
legalDoc()
o.whole = rows()
const text = ST.serializeTab(app.tab, app.view.state)
o.saved = rowsOf(ST.parseFile(JSON.stringify(text)).doc).join() === rows().join()
const dom = document.createElement('div')
const { DOMSerializer } = await import('prosemirror-model')
dom.append(DOMSerializer.fromSchema(S).serializeFragment(app.view.state.doc.content))
o.copied = rowsOf(PMParser.fromSchema(S).parse(dom))
const trip = async () => {
  const buffer = await exportDOCX(app.view.state.doc, app.meta).blob.arrayBuffer(),
    numbering = new TextDecoder().decode(await zipParts(buffer)('word/numbering.xml', true))
  return { numbering, doc: (await readDocx(buffer)).doc }
}
const lists = doc => {
  const out = []
  doc.descendants(n => {
    if (/_list$/.test(n.type.name))
      out.push(
        [
          n.type.name[0],
          n.attrs.kind,
          n.attrs.order,
          n.attrs.cont,
          n.attrs.base,
          n.attrs.tight,
          n.attrs.levels?.length || 0
        ].join()
      )
  })
  return out
}
{
  const { numbering, doc } = await trip()
  o.docxLabels = rowsOf(doc)
  o.docxSame = [lists(app.view.state.doc), lists(doc)]
  o.docxLevels =
    JSON.stringify(doc.firstChild.attrs.levels) === JSON.stringify(app.view.state.doc.firstChild.attrs.levels)
  o.abstract = (numbering.match(/<w:abstractNum .*?<\/w:lvl>.*?<\/w:lvl>.*?<\/w:lvl>/) || [''])[0]
  o.nums = numbering.match(/<w:num .*?<\/w:num>/g)
}
// עיצוב של רמה אחת, תבליטים מיוחדים ורשימה פנימית שיש לה תבנית משלה
set(p('אחד'), p('שניים'), p('שלושה'), p('ביניים'), p('ארבעה'), p('חמישה'))
pick('אחד', 'שלושה')
C.applyFormat({ spec: { fmt: 'bullet', text: '➢', color: '#1155aa', size: 14 } })
pick('שניים', 'שלושה')
C.runCommand('list_sink')
C.applyFormat({ spec: { fmt: 'hebrew1', text: '[%1]', jc: 'end', bold: false } })
C.setListIndent({ ind: { start: 1500, hang: 700 }, suff: 'nothing' })
pick('ארבעה', 'חמישה')
C.applyFormat({ spec: kindLevel('upper-roman', 0) })
{
  const { numbering, doc } = await trip()
  const levels = d => {
    const out = []
    d.descendants(n => {
      if (/_list$/.test(n.type.name)) out.push(n.attrs.levels || n.attrs.kind)
    })
    return out
  }
  o.special = [rowsOf(doc), levels(doc)]
  o.wingdings = /Wingdings/.test(numbering)
}
legalDoc()
o.txt = exportText(app.view.state.doc, app.meta).split('\n').filter(Boolean)
o.html = [
  ...new DOMParser().parseFromString(exportHTML(app.view.state.doc, app.meta), 'text/html').querySelectorAll('li')
].map(li => li.dataset.label + '|' + li.className + '|' + li.getAttribute('style'))
// ערכים זרים בקובץ לא נכנסים לעיצוב
set(
  S.nodes.ordered_list.create(
    { levels: [{ fmt: 'x', text: 'א%1', color: 'red;background:url(x)', size: 'a', ind: { start: 'x' } }] },
    [S.nodes.list_item.create(null, p('אחד'))]
  )
)
await w(100)
o.dirty = [rows(), app.view.dom.querySelector('li').getAttribute('style')]
return o
