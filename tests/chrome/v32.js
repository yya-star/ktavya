// ברירות מחדל (תצוגת דפים, סרגל ביאורים במקומות שונים וקיפול), מפריד לכל מערכת, סינון בשולחן הביאורים,
// חיפוש ועריכת סגנון, חזרה לציון, קיצור מערכת אחרת בתוך ביאור (בלי ביאור פנימי; Shift+F4 כן), בדיקת דף,
// תיקון טקסט מתצוגת העמודים, הדפסת דפי הכתיבה, ותיבות טקסט ותמונות של Word נשמרות.
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const w = ms => new Promise(r => setTimeout(r, ms)),
  dlg = () => [...document.querySelectorAll('.dlg')].at(-1),
  closeDlg = () => {
    dlg()?.querySelector('.dlg-x')?.click()
  }
const out = {}
// ---- ברירות מחדל ----
out.defaults = {
  writeLayout: app.prefs.writeLayout,
  pageWriteActive: !!app.pageWrite?.active,
  strip: !document.querySelector('.note-strip').hidden,
  stripPlace: document.querySelector('.note-strip').dataset.place
}
{
  const v = app.view
  v.focus()
  v.dispatch(v.state.tr.insertText('שלום'))
  out.defaults.typed = v.state.doc.textContent.includes('שלום')
}
const strip = document.querySelector('.note-strip')
for (const where of ['bottom', 'side', 'top']) {
  app.prefs.noteStrip = where
  app.emit('notestrip')
  await w(80)
  out['strip_' + where] = {
    place: strip.dataset.place,
    parent: strip.parentElement === app.instance.ws.el ? 'workspace' : 'body',
    beforeStatus: strip.nextElementSibling === app.instance.status.el
  }
}
strip.querySelector('.note-strip-toggle').click()
await w(50)
out.collapse = {
  collapsed: strip.classList.contains('collapsed'),
  buttonsHidden: !strip.querySelector('.series-buttons').getClientRects().length,
  pref: app.prefs.noteStripClosed
}
strip.querySelector('.note-strip-toggle').click()
await w(50)
out.expand = !strip.classList.contains('collapsed')
app.prefs.noteStrip = 'off'
app.emit('notestrip')
await w(50)
out.stripOff = strip.hidden
app.prefs.noteStrip = 'top'
app.emit('notestrip')
// ---- מסמך בדיקה ----
const S = app.view.state.schema,
  N = S.nodes,
  meta = newDocMeta('בדיקת 3.2')
Object.assign(meta.systems[0], {
  separator: 'full',
  ruleWidth: 62,
  ruleThickness: 2,
  ruleColor: '#336699',
  ruleSpace: 5
})
const note = (id, sys, c) => N.note.create({ id, sys }, c)
const h = i => N.heading.create({ id: 'h' + i, level: 1 }, S.text('כותרת ' + i))
const p = (i, c) => N.paragraph.create({ id: 'p' + i }, [S.text('גוף הטקסט מספר ' + i + ' '), c])
F.addTab(
  F.makeTab(
    N.doc.create(null, [
      h(1),
      p(1, note('a', 's1', [S.text('אב'), note('c', 's2', S.text('ילד'))])),
      h(2),
      p(2, note('b', 's2', S.text('אחר')))
    ]),
    meta
  )
)
app.ui.setView('write')
app.ui.writeLayout('pages')
await w(700)
const r = app.pageWrite.paper.querySelector('.pw-sys[data-sys=s1] .pw-sep')
out.rule = {
  found: !!r,
  color: r && getComputedStyle(r, '::before').borderTopColor,
  space: r?.style.paddingBottom,
  other: getComputedStyle(app.pageWrite.paper.querySelector('.pw-sys[data-sys=s2] .pw-sep'), '::before').borderTopColor
}
const saved = parseFile(JSON.stringify(serializeTab(app.tab))).meta
out.rulePersist = [saved.systems[0].ruleWidth, saved.systems[0].separator, saved.systems[1].ruleWidth ?? null]
// ---- בדיקת דף ----
runCommand('check_page_objects')
await w(600)
out.pageCheck = dlg()?.textContent.includes('נכנסות')
closeDlg()
// ---- שולחן הביאורים ----
app.ui.setView('notes')
await w(400)
const chapter = document.querySelector('[aria-label="סינון לפי כותרת"]')
chapter.value = 'h2'
chapter.dispatchEvent(new Event('change'))
out.deskChapter = app.desk
  .visibleCards()
  .map(c => c.id)
  .join()
chapter.value = ''
chapter.dispatchEvent(new Event('change'))
;[...document.querySelectorAll('.desk-chk')]
  .find(e => /עם (ביאור פנימי|הערה פנימית)/.test(e.textContent))
  .querySelector('input')
  .click()
out.deskNested = app.desk
  .visibleCards()
  .map(c => c.id)
  .join()
app.ui.setView('write')
await w(300)
// ---- חלונית סגנונות: חיפוש ועריכה ----
app.ui.stylesPane()
await w(300)
const q = document.querySelector('.sp-search') || document.querySelector('.style-search')
q.value = 'כותרת'
q.dispatchEvent(new Event('input'))
await w(50)
out.styleSearch = [...document.querySelectorAll('.sp-row .sp-name')]
  .map(b => b.textContent)
  .slice(0, 4) /* חלונית חדשה */
q.value = ''
q.dispatchEvent(new Event('input'))
const { editStyleCard } = await import('ky/src/ui/styles/stylecard.js')
const body = app.meta.styles.para.body || Object.values(app.meta.styles.para)[0]
editStyleCard({ st: body, kind: 'para', id: 'body', name: 'גוף' })
await w(100)
const d = dlg()
out.styleCard = {
  title: d.querySelector('h2').textContent,
  specimen: !!d.querySelector('.style-specimen'),
  impact: d.querySelector('.style-impact')?.textContent.includes('פסקאות')
}
const size = d.querySelector('input[type=number]')
size.value = '15'
size.dispatchEvent(new Event('input', { bubbles: true }))
out.styleCard.preview = d.querySelector('.style-specimen').style.fontSize
d.querySelector('.dlg-foot .pri').click()
await w(200)
out.styleCard.saved = body.size
runCommand('undo')
await w(200)
out.styleCard.undone = (app.meta.styles.para.body || Object.values(app.meta.styles.para)[0]).size !== 15
// ---- קיצור של מערכת אחרת בתוך ביאור / Shift+F4 / חזרה לציון ----
const { toggleNote, openNoteById } = await import('ky/src/editor/notes.js')
const count = () => {
  let n = 0
  app.view.state.doc.descendants(x => {
    if (x.type.name === 'note') n++
  })
  return n
}
app.ui.writeLayout('flow')
await w(400)
const n0 = count()
openNoteById('b')
await w(300)
out.noteOpen = !!app.activeInner
app.prefs.noteInNote = 'off' // ביאור בתוך ביאור – v378n
toggleNote('s1')()
await w(300)
delete app.prefs.noteInNote
out.otherShortcut = { notes: count() - n0, closed: !app.activeInner }
openNoteById('b')
await w(300)
runCommand('note_nested')
await w(300)
out.shiftF4 = { notes: count() - n0, nestedSystem: app.meta.systems.some(s => s.nestedOnly) }
runCommand('undo')
await w(200)
openNoteById('a')
await w(300)
const lab = document.querySelector('.note-pop .np-lab')
out.labelBack = { has: !!lab, title: lab?.title }
lab?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
await w(300)
out.labelBack.closed = !app.activeInner
// ---- תיקון טקסט מתצוגת העמודים ----
app.ui.setView('split')
await w(1500)
const piece = [...document.querySelectorAll('.flow-piece[data-flow-id]')].find(x =>
  x.textContent.includes('גוף הטקסט מספר 2')
)
const { editPrintedFragment } = await import('ky/src/ui/pages/fragmentedit.js')
out.fix = { opened: piece ? editPrintedFragment(piece) : false }
const ta = dlg()?.querySelector('textarea')
if (ta) {
  ta.value = ta.value.replace('מספר', 'מס׳')
  dlg().querySelector('.dlg-foot .pri').click()
  await w(200)
}
out.fix.applied = app.view.state.doc.textContent.includes('גוף הטקסט מס׳ 2')
out.fix.noteKept = count()
app.ui.setView('write')
app.ui.writeLayout('pages')
await w(600)
// ---- הדפסת דפי הכתיבה ----
const { standardPrint } = await import('ky/src/ui/pages/standardprint.js')
let printed = 0
const op = window.print
window.print = () => {
  printed++
}
await standardPrint()
out.printWrite = { printed, sheets: document.querySelectorAll('#print-root .standard-sheet').length > 0 }
window.print = op
app.meta.settings.standardHeader = 'כותרת בדיקה'
app.metaChanged()
await w(700)
out.header = [...app.pageWrite.paper.querySelectorAll('.pw-top,.pw-first-header')].some(
  e => e.textContent === 'כותרת בדיקה'
)
// ---- Word: תיבות טקסט ותמונה בתוך פסקה ----
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)),
  src = b64(window.FIXV32['boxes.docx'])
await F.openWord(new File([src], 'boxes.docx'))
await w(1500)
const objs = []
app.view.state.doc.descendants(n => {
  if (n.type.name === 'word_object') objs.push(n.attrs.src ? 'image' : 'box:' + n.attrs.label.split('\n')[0])
})
out.wordObjects = objs
const v = app.view
let at = null
v.state.doc.descendants((n, pos) => {
  if (at == null && n.isText && n.text.includes('BeforeBox')) at = pos + 1
})
v.dispatch(v.state.tr.insertText('X', at))
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { zipParts } = await import('ky/src/io/docx.js')
const res = await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)
const rd = zipParts(res.bytes.buffer.slice(res.bytes.byteOffset, res.bytes.byteOffset + res.bytes.byteLength))
const xml = new TextDecoder().decode(await rd('word/document.xml', true))
out.wordSave = {
  txbx: (xml.match(/txbxContent/g) || []).length,
  drawing: (xml.match(/<w:drawing/g) || []).length,
  pict: (xml.match(/<w:pict/g) || []).length,
  edited: xml.includes('BXeforeBox')
}
return out
