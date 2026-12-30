// סמלים (חלון, חיפוש, אחרונים, ‎Alt+X), תווים בקיצור, קטעים מוכנים (שמירה, הוספה בחיבור אחר, F3) וחזרה על הפעולה האחרונה (F4)
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { runCommand, shortcutMap } = await import('ky/src/commands.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { TextSelection, NodeSelection } = await import('prosemirror-state')
const A = await import('ky/src/editor/typing/autotext.js')
const { SYMBOL_GROUPS, findSymbols } = await import('ky/src/ui/symbols/data.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const until = async f => {
  for (let i = 0; i < 60; i++) {
    const got = f()
    if (got) return got
    await w(50)
  }
  return null
}
const fresh = async () => {
  await app.file.newDoc('plain')
  await w(400)
  return app.view
}
let v = await fresh()
const out = {},
  M = S.marks
const para = (content, attrs = {}) =>
  S.nodes.paragraph.create(attrs, typeof content === 'string' ? (content ? S.text(content) : null) : content)
const setDoc = (...nodes) => {
  v.dispatch(
    v.state.tr.replaceWith(
      0,
      v.state.doc.content.size,
      nodes.map(n => (n.type ? n : para(n)))
    )
  )
  select(v.state.doc.content.size - 1)
}
const select = (from, to = from) => {
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, from, to)).setMeta('closeHistory$', true))
  v.focus()
}
const key = (k, mods = {}, code = k) =>
  v.dom.dispatchEvent(new KeyboardEvent('keydown', { key: k, code, bubbles: true, cancelable: true, ...mods }))
const codes = text => [...text].map(c => (/[א-תa-z0-9 ]/.test(c) ? c : 'U+' + c.codePointAt(0).toString(16))).join('')
const text = () => v.state.doc.children.map(n => n.textContent).join(' | ')
const said = part => [...document.querySelectorAll('.toast')].some(t => t.textContent.includes(part))

// ----- תווים בקיצור -----
const map = shortcutMap()
out.keys = ['Mod-Shift-Space', 'Mod-Shift--', 'Mod-Alt-.', 'Alt-x', 'F3', 'Alt-F3', 'F4'].map(k => k + ' ' + map[k])
setDoc('אב')
key(' ', { ctrlKey: true, shiftKey: true }, 'Space')
key('_', { ctrlKey: true, shiftKey: true, keyCode: 189 }, 'Minus')
for (const id of ['soft_hyphen', 'en_dash', 'em_dash', 'ellipsis']) runCommand(id)
out.chars = codes(text())

// ----- Alt+X -----
const toggle = start => {
  setDoc(start)
  key('x', { altKey: true }, 'KeyX')
  const first = text()
  key('x', { altKey: true }, 'KeyX')
  return [first, text()]
}
out.unicode = {
  code: toggle('סימן 05be'),
  prefix: toggle('u+20AA'),
  letter: toggle('שלום'),
  glued: toggle('abc05D0'),
  emoji: toggle('1F54E'),
  shortWord: toggle('עמוד 40')
}
setDoc('')
key('x', { altKey: true }, 'KeyX')
out.unicode.empty = [text(), said('יש להציב את הסמן אחרי תו')]

// ----- חלון הסמלים -----
const all = SYMBOL_GROUPS.flatMap(g => g.list)
out.symbols = {
  groups: SYMBOL_GROUPS.map(g => g.name + ' ' + g.list.length),
  noName: all.filter(s => !s.name || !s.ch || !s.shown).length,
  repeatedInGroup: SYMBOL_GROUPS.filter(g => new Set(g.list.map(s => s.ch)).size !== g.list.length).map(g => g.id),
  search: ['שקל', '20AC', 'חץ ימינה', '½', 'e עם גג', 'אין כזה'].map(q =>
    findSymbols(q)
      .slice(0, 3)
      .map(s => s.ch)
      .join(' ')
  )
}
setDoc([S.text('גודל ', [M.bold.create()])].map(t => para([t]))[0])
runCommand('symbol')
const dlg = await until(() => document.querySelector('.symbols-dlg'))
const search = dlg.querySelector('input')
search.value = 'שקל'
search.dispatchEvent(new Event('input', { bubbles: true }))
const cell = dlg.querySelector('.sym-main .sym')
cell.click()
cell.click()
dlg.querySelector('[data-group=greek]').click()
;[...dlg.querySelectorAll('.sym-main .sym')].find(b => b.textContent === 'α').click()
out.symbols.inserted = [
  text(),
  v.state.doc.firstChild.childCount,
  dlg.isConnected,
  dlg.querySelector('.sym-said').textContent
]
out.symbols.recent = [...dlg.querySelectorAll('.sym-recent .sym')].slice(0, 3).map(b => b.textContent)
document.querySelector('.dlg-x').click()
await w(100)
runCommand('repeat_last')
out.symbols.repeated = text()
// תמונה מסומנת לא נמחקת בהוספת תו
setDoc(S.nodes.divider.create({ kind: 'line' }), 'אחרי')
v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, 0)))
out.symbols.onNode = [runCommand('nbsp'), v.state.doc.firstChild.type.name]

// התפריט שברצועה
document.querySelector('.rtab[data-tab=insert]').click()
await w(300)
select(v.state.doc.content.size - 1)
document.querySelector('[data-tool=symbols]').click()
const panel = document.querySelector('.sym-panel')
out.ribbon = [panel.querySelectorAll('.sym').length, panel.querySelector('.sym').textContent]
panel.querySelector('.sym').click()
out.ribbon.push(text(), !document.querySelector('.sym-panel'))

// ----- קטעים מוכנים -----
const foot = app.meta.systems.find(s => s.role === 'foot').id
const cellOf = t => S.nodes.table_cell.create(null, para(t))
const table = S.nodes.table.create(null, S.nodes.table_row.create(null, [cellOf('א'), cellOf('ב')]))
const note = S.nodes.note.create({ id: 'src1', sys: foot }, S.text('תוכן ההערה'))
setDoc(
  'לפני',
  para([S.text('בס״ד ', [M.bold.create()]), S.text('פתיחה', [M.anchor.create({ nid: 'src1' })]), note], {
    align: 'center'
  }),
  table,
  'סוף'
)
const from = v.state.doc.firstChild.nodeSize + 1
select(from, v.state.doc.content.size - 1)
runCommand('autotext_save')
const save = await until(() => document.querySelector('.dlg'))
save.querySelector('input').value = 'פתיח'
;[...save.querySelectorAll('button')].find(b => b.textContent === 'שמירה').click()
await w(200)
select(1, 5)
A.saveBlock(v.state.selection, 'מילה')
out.blocks = { saved: A.savedBlocks().map(b => [b.name, b.systems.map(s => s.role)]) }

// בחיבור אחר, שבו למערכת ההערות מזהה אחר
v = await fresh()
app.meta.systems.find(s => s.role === 'foot').id = 'other'
app.metaChanged()
setDoc('כאן פתיח')
const expand = async () => {
  key('F3')
  await w(60)
}
await expand()
const shape = []
const ids = []
v.state.doc.descendants(n => {
  if (n.isText) shape.push(n.text + (n.marks.length ? ' [' + n.marks.map(m => m.type.name).join() + ']' : ''))
  else
    shape.push(
      n.type.name + (n.attrs.align ? ' ' + n.attrs.align : '') + (n.type.name === 'note' ? ' ' + n.attrs.sys : '')
    )
  if (n.type.name === 'note') ids.push(n.attrs.id)
  for (const m of n.marks || []) if (m.attrs.nid) ids.push(m.attrs.nid)
})
out.blocks.expanded = shape
out.blocks.newIds = ids.length === 2 && ids[0] === ids[1] && ids[0] !== 'src1'
runCommand('undo')
out.blocks.undo = text()
setDoc('הבא: ')
key('F4')
out.blocks.repeated = v.state.doc.children.map(n => n.type.name + ' ' + n.textContent)
setDoc('כאן פתיח')
// שם שעומד לבד בפסקה: הפסקאות של הקטע נכנסות שלמות, עם היישור שלהן
setDoc('ראש', 'פתיח', 'המשך')
select(10)
await expand()
out.blocks.alone = v.state.doc.children.map(n => n.type.name + ' ' + n.attrs.align + ' ' + n.textContent)
v.dispatch(v.state.tr.insertText('+'))
out.blocks.caret = v.state.doc.child(3).textContent
setDoc('כאן פתיח')
// הוספה חוזרת: לכל הערה מזהה משלה
await expand()
A.insertBlockText(v, A.savedBlocks()[0])
const seen = []
v.state.doc.descendants(n => {
  if (n.type.name === 'note') seen.push(n.attrs.id)
})
out.blocks.twice = [seen.length, new Set(seen).size]
setDoc('אין קטע בשם הזה')
await expand()
out.blocks.unknown = [text(), said('לא נמצא קטע מוכן')]
setDoc('הפתיח')
await expand()
out.blocks.notInside = text()
// בתוך ביאור נכנס רק מה שמותר בו
runCommand('note:' + app.meta.systems[0].id)
await w(300)
const inner = app.activeInner.innerView
inner.dispatch(inner.state.tr.insertText('פתיח'))
runCommand('autotext_expand')
await w(60)
v.state.doc.check()
out.blocks.inNote = inner.state.doc.textContent
runCommand('note_close')
await w(100)
// קטע של "כלי כתיבה" פעיל מופיע באותה רשימה
userPrefs.prefs.tools.enabled.push('reference')
out.blocks.all = A.allBlocks().map(b => b.name)

// החלון: תצוגה מקדימה, שינוי שם ומחיקה
setDoc('סוף')
runCommand('autotext')
const box = await until(() => document.querySelector('.autotext-dlg'))
const item = name => [...box.querySelectorAll('.at-item')].find(n => n.firstChild.textContent === name)
const press = (name, root = box) => [...root.querySelectorAll('button')].find(b => b.textContent === name)
item('פתיח').click()
out.window = {
  preview: [!!box.querySelector('.at-page table'), box.querySelector('.at-page').textContent.slice(0, 10)]
}
item('מקום להשלמת מקור').click()
out.window.toolLocked = press('מחיקה').disabled
item('מילה').click()
press('שינוי שם…').click()
const ask = await until(() => [...document.querySelectorAll('.dlg')].find(d => d !== box))
ask.querySelector('input').value = 'מילה אחרת'
press('אישור', ask).click()
await until(() => item('מילה אחרת'))
item('מילה אחרת').click()
press('הוספה').click()
await w(100)
out.window.added = [text(), !document.querySelector('.autotext-dlg')]
A.deleteBlock(A.savedBlocks().find(b => b.name === 'מילה אחרת').id)
out.window.left = A.savedBlocks().map(b => b.name)
setDoc('')
runCommand('autotext_save')
await w(60)
out.window.nothing = said('סמנו קודם')

// ----- חזרה על הפעולה האחרונה -----
const marksAt = pos =>
  v.state.doc
    .resolve(pos + 1)
    .marks()
    .map(m => m.type.name + (m.attrs.color || m.attrs.family || m.attrs.pt || ''))
const { setMarkAttr } = await import('ky/src/commands.js')
setDoc('אחת שתיים שלוש')
select(1, 4)
runCommand('mark_bold')
select(5, 10)
key('F4')
key('F4') // כבר מודגש: נשאר מודגש
out.repeat = { bold: [marksAt(1), marksAt(5), marksAt(12)] }
select(1, 4)
// כמה פעולות של חלון אחד נשמרות יחד
setMarkAttr(M.color, { color: '#1d4e89' })
setMarkAttr(M.size, { pt: 20 })
await w(20)
select(11, 15)
key('F4')
out.repeat.dialog = marksAt(12)
runCommand('undo')
key('F4')
out.repeat.afterUndo = marksAt(12)
setDoc('א', 'ב')
select(1)
runCommand('align_center')
select(4)
key('F4')
out.repeat.align = v.state.doc.children.map(n => n.attrs.align)
runCommand('undo')
runCommand('redo')
out.repeat.redo = v.state.doc.children.map(n => n.attrs.align)
select(1)
runCommand('show_marks')
runCommand('show_marks')
runCommand('indent_more')
key('F4')
out.repeat.indent = v.state.doc.firstChild.attrs.indent
return out
