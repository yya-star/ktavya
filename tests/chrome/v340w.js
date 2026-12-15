// שני בוררים לחלון הכתיבה (docs/WRITEVIEW-PLAN.md):
// 1. "איפה הביאורים נפתחים" משנה את צורת העריכה של כל המערכות (סטנדרט אחד); מערכת עם צורה משלה – נשארת.
// 2. חיבור ישן שבו הערות שוליים וכותרות צד נשמרו כ"חלון צף" נפתח לפי הסטנדרט (פעם אחת, editStd).
// 3. שני חיבורים פתוחים – כל אחד זוכר את התצוגה שלו, והחלפת תצוגה לא מסמנת את הקובץ כלא שמור.
// 4. בזרימה: סגירה/פתיחה של ביאורים בבחירה, הכול, ולפי מצב סגור – הציון בלבד.
// 5. משתמש חדש (בלי העדפות) – מתחת לפסקה; משתמש קיים – כמו שהיה.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { example } = await import('ky/src/doc/examples.js')
const { editMode } = await import('ky/src/editor/notes.js')
const { normalizeMeta, checkPrefs } = await import('ky/src/io/storage.js')
const { runCommand } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
const o = {}
// 1
app.ui.writeLayout('flow')
await w(200)
runCommand('note_edit_popup')
await w(200)
o.allPopup = app.meta.systems.filter(s => !s.edit || s.edit === 'default').every(s => editMode(s) === 'popup')
const own = app.meta.systems.find(s => s.edit && s.edit !== 'default')
o.ownKept = own ? editMode(own) === own.edit : 'none'
o.statusText = document.querySelector('.note-open-seg .seg.on')?.textContent
// 2
const old = example('writing').meta
for (const s of old.systems) if (s.role === 'foot' || s.role === 'side') s.edit = 'popup'
delete old.settings.editStd
const nm = normalizeMeta(JSON.parse(JSON.stringify(old)))
o.oldFixed = nm.systems
  .filter(s => s.role === 'foot' || s.role === 'side')
  .map(s => s.edit)
  .join(',')
const again = JSON.parse(JSON.stringify(nm))
again.systems.find(s => s.role === 'foot').edit = 'popup'
o.choiceKept = normalizeMeta(again).systems.find(s => s.role === 'foot').edit
// 3
const A = app.tab
const e = example('writing')
const B = F.addTab(F.makeTab(e.doc, e.meta))
await w(400)
runCommand('note_edit_inline')
app.ui.writeLayout('pages')
await w(300)
const dirtyB = !!B.dirty
F.switchTab(A)
await w(400)
o.backToA = [app.prefs.writeLayout, app.prefs.noteOpen].join('/')
F.switchTab(B)
await w(400)
o.backToB = [app.prefs.writeLayout, app.prefs.noteOpen].join('/')
o.notDirty = !dirtyB && !B.dirty
// 4
app.ui.writeLayout('flow')
await w(300)
const v = app.view,
  ids = []
v.state.doc.descendants(n => {
  if (n.type.name === 'note') ids.push(n.attrs.id)
})
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1, v.state.doc.content.size - 1)))
runCommand('note_fold')
await w(300)
const closedNow = () =>
  [...v.dom.querySelectorAll('.nref.inlinemode')].filter(e => e.classList.contains('nclosed')).length
o.foldSel = closedNow() > 0 && closedNow() === v.dom.querySelectorAll('.nref.inlinemode').length
runCommand('note_open_all')
await w(300)
o.openAll = closedNow() === 0 && [...v.dom.querySelectorAll('.nref.inlinemode .np')].some(e => e.textContent.length > 2)
runCommand('note_close_all')
await w(300)
o.closeAll = closedNow() === v.dom.querySelectorAll('.nref.inlinemode').length
o.notesChecked = ids.length > 3
runCommand('note_open_all')
await F.closeTab(B, { force: true })
await w(300)
// 5
o.newUser = checkPrefs({}).prefs.noteOpen
o.oldUser = checkPrefs({ writeLayout: 'flow', zoom: 1 }).prefs.noteOpen ?? null
return o
