// החלונות של "הפניות" כמו שמשתמש עובד איתם: כיתוב עם תווית חדשה, תוכן עניינים שכבר קיים (גם כשהסמן רחוק ממנו),
// הפניה, סימון למפתח בחלון שנשאר פתוח, מקורות וציטוט, הערות שוליים (מספור, המרה וסימן משלה) ולחיצה ימנית
const { app } = await import('ky/src/ctx.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { refMenu } = await import('ky/src/ui/refmenu.js')
const { computeNumbering } = await import('ky/src/editor/plugins.js')
const { placeOf } = await import('ky/src/doc/notenumbers.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection, NodeSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const N = S.nodes,
  o = {}
await app.file.newDoc('plain')
await w(500)
const v = app.view
const P = (...c) =>
  N.paragraph.create(
    { id: newId() },
    c.filter(Boolean).map(x => (typeof x === 'string' ? S.text(x) : x))
  )
const H = (t, level = 1) => N.heading.create({ id: newId(), level }, S.text(t))
const note = t => N.note.create({ id: newId(), sys: 's4' }, S.text(t))
const set = (...kids) => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, kids))
const caret = (text, to = 0) => {
  let at = null
  v.state.doc.descendants((n, p) => void (at ??= n.isText && n.text.includes(text) ? p + n.text.indexOf(text) : null))
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at, at + to)))
  v.focus()
}
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const titles = () => [...document.querySelectorAll('.dlg h2')].map(h => h.textContent)
const open = async id => {
  runCommand(id)
  for (let i = 0; i < 40 && !dlg(); i++) await w(50)
  await w(60)
}
const field = label => {
  const l = [...dlg().querySelectorAll('label.l')].find(x => x.textContent === label)
  const next = l.nextElementSibling
  return next.matches('input,select') ? next : next.querySelector('input,select')
}
const type = (input, value) => {
  input.focus()
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
}
const press = async label => {
  ;[...dlg().querySelectorAll('button')].find(b => b.textContent === label).click()
  await w(80)
}
const tick = label =>
  dlg()
    .querySelectorAll('.chk-line')
    .forEach(l => l.textContent.trim() === label && l.querySelector('input').click())
const count = type => {
  let n = 0
  v.state.doc.descendants(x => void (x.type.name === type && n++))
  return n
}

// ---------- כיתוב ----------
set(H('פרק'), P('שורה ראשונה'), H('עוד'), P('שורה אחרונה'))
caret('ראשונה')
await open('caption_add')
o.captionDialog = [titles(), dlg().querySelector('output').textContent]
type(field('תווית'), '\n')
type(dlg().querySelector('.cap-label input'), 'מפה')
type(field('טקסט'), 'הדרך לירושלים')
type(field('מספור'), 'roman-up')
o.sample = dlg().querySelector('output').textContent
await press('הוספה')
o.caption = v.state.doc.child(2).children.map(c => c.text || c.attrs.n)
o.captionCaret = v.state.selection.$from.parent === v.state.doc.child(2)
undo(v.state, v.dispatch)
o.captionUndo = v.state.doc.childCount

// ---------- תוכן עניינים: עורך את הקיים ----------
caret('ראשונה')
runCommand('toc')
caret('אחרונה')
await open('toc_options')
o.tocTitle = titles()
type(field('כותרת'), 'התוכן שלי')
type(field('מוליך'), 'line')
type(field('רמות כותרת'), '3')
await press('עדכון')
const toc = v.state.doc.children.filter(n => n.type.name === 'toc')
o.toc = [toc.length, toc[0].attrs.title, toc[0].attrs.leader, toc[0].attrs.depth]

// ---------- הפניה ----------
caret('אחרונה')
await open('xref')
o.targets = [...dlg().querySelectorAll('.ref-group')].map(g => g.textContent)
dlg().querySelector('.ref-row').click()
type(field('להציג'), 'page')
o.shown = [...dlg().querySelectorAll('.xref-more label:not([hidden])')].map(l => l.textContent)
tick('להוסיף "לעיל" או "להלן"')
await press('הוספה')
let ref = null
v.state.doc.descendants(n => void (ref ??= n.type.name === 'xref' ? n : null))
o.xref = [ref.attrs.show, ref.attrs.word, ref.attrs.rel, ref.attrs.cache]

// ---------- סימון למפתח: החלון נשאר פתוח ----------
set(P('תורה ועבודה וגמילות חסדים'), P('ועוד עבודה כאן'), P('סוף'))
caret('תורה', 4)
await open('index_mark')
o.term = field('ערך').value
await press('סימון')
o.stays = titles()
caret('עבודה', 5)
await w(50)
o.follows = field('ערך').value
await press('סימון כל ההופעות')
o.status = dlg().querySelector('[role=status]').textContent
await press('סגירה')
o.closed = titles()
o.entries = count('index_entry')
undo(v.state, v.dispatch)
o.allUndone = count('index_entry')
await open('index_insert')
type(field('תתי־ערכים'), '1')
tick('אות לפני כל קבוצה (א, ב, ג)')
await press('הוספה')
const { letters, runin, ranges } = v.state.doc.children.find(n => n.type.name === 'index_block').attrs
o.index = [letters, runin, ranges]

// ---------- מקורות ----------
set(P('כמו שכתב '), P('סוף'))
caret('כמו')
await open('cite_insert')
o.empty = dlg().querySelector('.ref-empty')?.textContent
await press('מקור חדש…')
type(dlg().querySelector('[data-source=author]'), 'לוי')
type(dlg().querySelector('[data-source=title]'), 'ספר המידות')
await press('שמירה')
type(field('עמוד'), '12')
o.citeSample = [...dlg().querySelectorAll('output')].at(-1).textContent
await press('הוספה')
o.cite = [app.meta.settings.sources.length, document.querySelector('.ProseMirror .cite').textContent]
await open('bib_insert')
await press('הוספה')
o.bib = [...document.querySelectorAll('.ProseMirror .bibl > *')].map(e => e.textContent)

// ---------- הערות שוליים ----------
set(
  P('אחת', note('א'), ' שתיים', note('ב'), ' שלוש', note('ג')),
  N.section_break.create({ id: newId(), start: 'continuous' }),
  P('ארבע', note('ד'))
)
const marks = () => {
  const { labels, order } = computeNumbering(v.state.doc, app.meta)
  return order.map(id => labels.get(id).mark)
}
caret('אחת')
o.marks = marks()
await open('footnote_dialog')
o.noteFields = [...dlg().querySelectorAll('label.l')].map(l => l.textContent)
type(field('צורת המספר'), 'roman')
type(field('מתחילים מ־'), '3')
type(field('מספור'), 'section')
type(field('מיקום'), 'end')
await press('החלה')
const foot = app.meta.systems.find(s => s.role === 'foot')
o.numbered = [marks(), foot.labelFmt, placeOf(app.meta, foot.id)]
undo(v.state, v.dispatch)
o.numberedUndo = marks()
let second = null
v.state.doc.descendants((n, p) => void (second ??= n.type.name === 'note' && n.textContent === 'ב' ? p : null))
v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, second)))
await w(100)
await open('note_mark')
type(dlg().querySelector('input'), '✡')
await press('אישור')
o.ownMark = marks()
runCommand('notes_to_end')
const systems = () => {
  const out = []
  v.state.doc.descendants(n => void (n.type.name === 'note' && out.push(n.attrs.sys)))
  return out.join()
}
o.converted = systems()
undo(v.state, v.dispatch)
o.convertedUndo = systems()

// ---------- לחיצה ימנית ----------
set(N.toc.create({ id: newId() }), H('ראשון'), P('כאן ', N.xref.create({ to: 'x', cache: 'ראשון' })))
await w(900)
const menuOf = sel =>
  (refMenu(v, document.querySelector('.ProseMirror ' + sel)) || []).map(i => (i === '-' ? i : i.label))
o.menus = [menuOf('.toc-row .toc-t'), menuOf('.xref'), menuOf('p')]
refMenu(v, document.querySelector('.ProseMirror .xref'))
  .find(i => i.label === 'הפיכה לטקסט רגיל')
  .run()
o.plain = v.state.doc.lastChild.textContent
refMenu(v, document.querySelector('.ProseMirror .toc'))
  .find(i => /^הסרת/.test(i.label))
  .run()
o.removed = count('toc')
// הסמן בתוך הערה, או מסמך ריק: הודעה ולא תקלה
set(P(''))
o.inEmpty = ['caption_add', 'toc_remove', 'notes_to_foot', 'toc_level_2'].map(id => {
  runCommand(id)
  return id
}).length
return o
