// פגישות בין הכלים החדשים: כותרת במקום שאין בו כותרות, תמונה במעקב אחר שינויים בקובץ Word, F4 אחרי חלון ואחרי פקודה
// שנטענת, ופקודות עריכה במסמך שסומן כסופי
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { TextScanner } = await import('ky/src/editor/textops.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { openWord } = await import('ky/src/io/fileops.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { setFinal } = await import('ky/src/editor/finaldoc.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async test => {
  for (let i = 0; i < 120 && !test(); i++) await wait(50)
  return !!test()
}
const out = {}
await app.file.newDoc('plain')
await wait(400)
const v = app.view,
  n = S.nodes
const p = text => n.paragraph.create(null, S.text(text))
const li = text => n.list_item.create(null, p(text))
const table = (...cells) =>
  n.table.create(
    null,
    cells.map(text => n.table_row.create(null, [n.table_cell.create(null, p(text))]))
  )
const setDoc = (...blocks) => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, blocks))
const placeOf = text => {
  let at = null
  v.state.doc.descendants((x, pos) => {
    if (at === null && x.isText && x.text.includes(text)) at = pos + x.text.indexOf(text)
  })
  return at
}
const select = (from, to = from) => {
  const a = placeOf(from),
    b = placeOf(to) + to.length
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, a, b)))
}
const names = () => {
  const all = []
  v.state.doc.descendants(x => {
    if (x.isTextblock) all.push(x.type.name + ' ' + x.textContent)
  })
  return all
}
const toast = () => {
  const text = [...document.querySelectorAll('.toast')].at(-1)?.textContent || ''
  for (const t of document.querySelectorAll('.toast')) t.remove()
  return text
}

// ----- כותרת בתא, בפריט ובבחירה שיש בה גם פסקה רגילה -----
setDoc(p('פסקה לפני'), table('בתוך תא'), n.bullet_list.create(null, [li('פריט')]), p('פסקה אחרי'))
select('בתוך תא')
out.heading = { cell: runCommand('h2'), said: toast() }
select('פריט')
out.heading.item = [runCommand('h2'), !!toast()]
select('פסקה לפני', 'פסקה אחרי')
out.heading.mixed = [runCommand('h2'), names(), toast()]
setDoc(p('סעיף ראשון'), table('סעיף בתא'))
{
  const { tr, n: count } = TextScanner.applyStyleToMatches(v.state, {
    query: 'סעיף',
    style: { kind: 'heading', level: 2 },
    atStart: true
  })
  v.dispatch(tr)
  out.heading.byWord = [count, names()]
}

// ----- תמונה שנוספה או נמחקה, עם כיתוב ובלי פסקה משלה, בקובץ Word -----
const canvas = document.createElement('canvas')
canvas.width = 60
canvas.height = 40
const picture = attrs => n.image.create({ src: canvas.toDataURL(), natW: 60, natH: 40, width: 30, ...attrs })
const by = { author: 'כהן', date: '2026-03-01T10:00:00Z' }
out.tracked = {}
for (const [name, attrs] of Object.entries({
  caption: { caption: 'כיתוב' },
  above: { caption: 'איור 1 שם', cap: { label: 'איור', fmt: 'num', chap: false, n: '1', above: true } },
  top: { caption: 'כיתוב', anchor: 'top' },
  around: { caption: 'כיתוב', wrap: 'around', align: 'right' }
}))
  for (const kind of ['ins', 'del']) {
    const doc = n.doc.create(null, [p('לפני'), picture({ ...attrs, tc: { [kind]: by } }), p('אחרי')])
    const buffer = await exportDOCX(doc, app.meta).blob.arrayBuffer()
    const xml = await zipParts(buffer)('word/document.xml')
    const back = (await readDocx(buffer)).doc
    out.tracked[name + ' ' + kind] = {
      marked: xml.getElementsByTagName('w:drawing')[0]?.closest(kind)?.getAttribute('w:author'),
      back: back.children.map(x =>
        x.type.name === 'image' ? ['image', x.attrs.caption, Object.keys(x.attrs.tc || {}).join()] : x.textContent
      )
    }
  }

// ----- F4 -----
const italics = () => {
  const all = []
  v.state.doc.descendants(x => {
    if (x.isText && x.marks.some(m => m.type.name === 'italic')) all.push(x.text)
  })
  return all
}
const dialogOpen = () => document.querySelector('.dlg')
const closeDialog = async () => {
  document.querySelector('.dlg .dlg-x')?.click()
  await wait(50)
}
const start = () => {
  setDoc(p('מוטה'), p('ראשון כאן'), p('שני כאן'))
  select('מוטה')
  runCommand('mark_italic') // הפעולה הקודמת: היא לא זו שחוזרים עליה
}
out.repeat = {}
start()
select('ראשון')
runCommand('table_choose')
await until(dialogOpen)
document.querySelector('.dlg .btn.pri').click()
await until(() => v.state.doc.children.some(x => x.type.name === 'table'))
await closeDialog()
select('שני')
runCommand('repeat_last')
out.repeat.dialog = [await until(dialogOpen), dialogOpen()?.getAttribute('aria-label'), italics()]
await closeDialog()

start()
select('ראשון')
runCommand('letter_big')

const before = v.state.doc
await until(() => v.state.doc !== before)
const after = v.state.doc
select('שני')
runCommand('repeat_last')
await until(() => v.state.doc !== after)
out.repeat.lazy = [v.state.doc.children.map(x => x.childCount), italics()]

// מי שהמשיך להקליד אחרי פקודה שלא שינתה דבר: ההקלדה אינה התוצאה שלה
start()
select('ראשון')
runCommand('word_count')
await until(dialogOpen)
await closeDialog()
v.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }))
v.dispatch(v.state.tr.insertText('הוקלד'))
select('שני')
runCommand('repeat_last')
out.repeat.typed = [!!dialogOpen(), italics()]

// גבול לתא: הכפתור נשאר כבוי, ולכן אסור להשוות לפיו
setDoc(table('ראשון', 'שני'), p('סוף'))
select('ראשון')
runCommand('para_border_box')
const edges = () => v.state.doc.firstChild.children.map(row => JSON.stringify(row.firstChild.toJSON()).length)
const [, plain] = edges()
select('שני')
runCommand('repeat_last')
out.repeat.cellBorder = edges()[1] > plain

// ----- הדבקת טבלה בתוך טבלה עם תאים ממוזגים: רק התאים שמדביקים עליהם משתנים -----
const cell = (text, attrs) => n.table_cell.create(attrs, p(text))
const row = (...cells) => n.table_row.create(null, cells)
const grid = () =>
  v.state.doc
    .child(1)
    .children.map(r =>
      r.children.map(c => c.textContent + (c.attrs.rowspan > 1 ? ' ↕' + c.attrs.rowspan : '')).join(' | ')
    )
out.paste = {}
const pasteAt = (name, text, html) => {
  setDoc(
    p('פסקה שלפני הטבלה, עם טקסט'),
    n.table.create(null, [
      row(cell('א1'), cell('גבוה', { rowspan: 3 }), cell('ג1')),
      row(cell('א2'), cell('ג2')),
      row(cell('א3'), cell('ג3'))
    ]),
    p('פסקה שאחרי')
  )
  select(text)
  v.pasteHTML(html)
  v.state.doc.check()
  out.paste[name] = [
    grid(),
    v.state.doc.firstChild.textContent,
    v.state.doc.childCount,
    v.state.selection.toJSON().type
  ]
}
pasteAt('split', 'א2', '<table><tr><td>X</td><td>Y</td></tr></table>')
pasteAt('merged', 'א1', '<table><tr><td>X</td><td rowspan="2">Y</td></tr><tr><td>Z</td></tr></table>')

// ----- ביטול של סימון בטווח שיש בו ביאורים, מקוננים או חתוכים: המסמך חוזר בדיוק -----
{
  let seed = 7
  const rnd = max => (seed = (seed * 48271) % 2147483647) % max
  const some = [
    S.marks.bold.create(),
    ...['#ff0000', '#0000ff'].map(color => S.marks.color.create({ color })),
    S.marks.sup.create(),
    S.marks.sub.create()
  ]
  const marksOf = () => some.filter(() => !rnd(3)).reduce((set, m) => m.addToSet(set), [])
  const inline = deep =>
    Array.from({ length: 1 + rnd(4) }, () =>
      deep < 2 && !rnd(3)
        ? n.note.create({ id: 'u' + rnd(1e6), sys: 's1' }, inline(deep + 1), marksOf())
        : S.text('אבגד'.slice(rnd(4)), marksOf())
    )
  const wrong = []
  for (let i = 0; i < 400; i++) {
    const { tr } = app.makeState(
      n.doc.create(null, [n.paragraph.create(null, inline(0)), n.paragraph.create(null, inline(0))])
    )
    const doc = tr.doc,
      ends = [rnd(doc.content.size + 1), rnd(doc.content.size + 1)].sort((a, b) => a - b),
      mark = some[rnd(some.length)]
    if (rnd(2)) tr.addMark(...ends, mark)
    else tr.removeMark(...ends, rnd(2) ? mark : mark.type)
    let now = tr.doc
    for (let k = tr.steps.length - 1; k >= 0; k--) {
      const back = tr.steps[k].invert(tr.docs[k]),
        undone = back.apply(now).doc
      if (!back.invert(now).apply(undone).doc.eq(now)) wrong.push(['redo', i, ends, mark.type.name])
      now = undone
    }
    if (!now.eq(doc)) wrong.push([i, ends, mark.type.name])
  }
  out.markUndo = wrong
}

// ----- טבלה שנחצית בין עמודים ונבנית מחדש באותה פעולה שמוחקת את מה שלפניה -----
setDoc(p('טקסט ארוך '.repeat(150)), table(...Array.from({ length: 60 }, (_, i) => 'שורה ' + i)))
out.rowBreak = [await until(() => document.querySelector('.pw-row'))]
{
  const { tr } = v.state
  tr.delete(0, tr.doc.firstChild.nodeSize)
  v.dispatch(tr.setNodeMarkup(0, null, { ...tr.doc.firstChild.attrs, borders: 'none' }))
  out.rowBreak.push(v.state.doc.childCount, v.dom.querySelectorAll('table').length)
}

// ----- סמן אחרי תמונה שהמסמך נגמר בה -----
setDoc(p('פסקה'), picture({}))
app.prefs.ruler = true
v.dispatch(
  v.state.tr.setSelection(
    Object.getPrototypeOf(TextSelection).fromJSON(v.state.doc, { type: 'gapcursor', pos: v.state.doc.content.size })
  )
)
{
  const errors = []
  const listen = e => errors.push(e.message)
  window.addEventListener('error', listen)
  for (const id of ['cols_2', 'move_up', 'move_down']) runCommand(id)
  await wait(200)
  window.removeEventListener('error', listen)
  app.prefs.ruler = false
  out.atEnd = [v.state.selection.toJSON().type, errors, toast()]
}

// ----- רשימות: Enter על רשימה שלמה שאחריה מפריד, ומחיקה במעקב של פריט שרשימה בתוכו -----
const key = name => {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
  return v.someProp('handleKeyDown', f => f(v, event))
}
const outline = node => (node.isText ? node.text : node.type.name + '(' + node.children.map(outline).join() + ')')
const divider = () => n.divider.create({ kind: 'line' })
setDoc(divider(), n.bullet_list.create(null, [li('ראשון'), li('אחרון')]), divider())
select('ראשון', 'אחרון')
key('Enter')
out.lists = { enter: outline(v.state.doc) }

app.meta.settings.track = true
app.metaChanged()
const mine = { ins: { author: app.prefs.authorName || '', date: '2026-03-01T10:00:00Z' } }
const inner = n.ordered_list.create(null, [li('פנימי')])
v.dispatch(
  v.state.tr
    .replaceWith(0, v.state.doc.content.size, [
      p('לפני'),
      n.bullet_list.create(null, [n.list_item.create(null, [n.paragraph.create({ tc: mine }), inner])]),
      p('אחרי')
    ])
    .setMeta('trackSettled', true)
)
select('לפני', 'אחרי')
key('Backspace') || v.dispatch(v.state.tr.deleteSelection())
v.state.doc.check()
out.lists.tracked = outline(v.state.doc)
{
  const { services } = await import('ky/src/ctx/services.js')
  const { logError } = services,
    errors = []
  services.logError = e => errors.push(e.message)
  v.dispatch(
    v.state.tr
      .replaceWith(0, v.state.doc.content.size, [n.heading.create({ level: 1 }, S.text('כותרת')), divider()])
      .setMeta('trackSettled', true)
  )
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1)))
  v.pasteHTML('<p>פסקה</p><ul><li>פריט</li></ul>')
  v.state.doc.check()
  out.lists.pasted = [outline(v.state.doc), errors]
  services.logError = logError
}
delete app.meta.settings.track
app.metaChanged()

// ----- מסמך סופי: הודעה מיד, בלי לפתוח חלון שאי אפשר לאשר -----
setDoc(p('מסמך שהסתיים'))
setFinal(true)
out.final = {}
for (const id of ['header_edit', 'pagenum_format', 'page_setup', 'columns_dialog', 'notes_form', 'brackets_to_notes']) {
  toast()
  const result = runCommand(id)
  await wait(400)
  out.final[id] = [result, !!dialogOpen()]
  await closeDialog()
}
runCommand('repeat_last')
out.final.text = v.state.doc.textContent
setFinal(false)
runCommand('header_edit')
out.final.open = await until(dialogOpen)
await closeDialog()

// ----- F4 במסמך Word, על פקודה שאינה זמינה בו -----
setDoc(p('פסקה ראשונה'))
select('ראשונה')
runCommand('ending_goblet')
toast()
{
  const { blob } = exportDOCX(n.doc.create(null, [p('מתוך קובץ')]), app.meta)
  await openWord(new File([blob], 'f4.docx'))
  await wait(400)
  const doc = app.view.state.doc
  runCommand('repeat_last')
  out.repeat.word = [app.view.state.doc.eq(doc), toast().slice(0, 21)]
}
return out
