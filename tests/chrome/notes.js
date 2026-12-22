// ביאורים בגוף: Ctrl+1 בסוף מילה ובאמצע מילה, חזרת הסמן, פתיחה חוזרת, ביאור ריק, keepEmptyNotes,
// ביאור מקונן עם שביל, מעבר בין ביאורים, מחיקה וביטול – בכל צורות העריכה
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { makeTab, addTab, emptyDoc } = await import('ky/src/io/fileops.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const S = app.view.state.schema
const { newDocMeta } = await import('ky/src/doc/model.js')
addTab(makeTab(emptyDoc('בדיקת ביאורים'), newDocMeta()))
app.ui.setView('write')
await w(400)
const v = app.view
const setDoc = txt => {
  const p = S.nodes.paragraph.create(null, S.text(txt))
  v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, p))
}
const at = off => {
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1 + off)))
  v.focus()
}
const notes = () => {
  const a = []
  v.state.doc.descendants((n, p) => {
    if (n.type.name === 'note')
      a.push({ p, size: n.nodeSize, sys: n.attrs.sys, text: n.textContent, kids: n.childCount })
  })
  return a
}
const editor = () => {
  const e = document.activeElement
  return e && e.closest && e.closest('.note-editor, [contenteditable]') !== v.dom && e !== v.dom ? e : null
}
const esc = async () => {
  const e = document.activeElement
  ;(e || document.body).dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
  )
  await w(250)
}
const type = async s => {
  document.execCommand('insertText', false, s)
  await w(150)
}
const textAround = () => {
  const sel = v.state.selection.from,
    $p = v.state.doc.resolve(sel)
  const nb = $p.nodeBefore
  return nb ? (nb.type.name === 'note' ? '[note]' : nb.text.slice(-3)) : '^'
}
const out = {}
for (const mode of ['popup', 'line', 'inline', 'paragraph', 'panel']) {
  for (const s of app.meta.systems) s.edit = mode
  if (app.meta.settings) app.meta.settings.noteEdit = mode
  const r = {}
  // סוף מילה
  setDoc('שלום עולם ומלואו')
  at(4)
  await w(100)
  runCommand('note:s1') || commands.get('note:s1')?.run()
  await w(400)
  r.opened = !!editor()
  await type('ביאור')
  await esc()
  let n = notes()
  r.end = { notes: n.length, text: n[0]?.text, caretAfterMark: v.state.selection.from === n[0]?.p + n[0]?.size }
  await type('X')
  r.end.typed = v.state.doc.textContent
  // פתיחה חוזרת מיד אחרי (הסמן אחרי הציון) והגדלה
  setDoc('שלום עולם ומלואו')
  at(4)
  runCommand('note:s1')
  await w(300)
  await type('א')
  await esc()
  runCommand('note:s1')
  await w(300)
  r.reopen = { sameNote: notes().length === 1, focus: !!editor() }
  await type('בגד הוסיף טקסט ארוך')
  await esc()
  n = notes()
  r.reopen.text = n[0]?.text
  r.reopen.caretAfter = v.state.selection.from === n[0]?.p + n[0]?.size
  // אמצע מילה
  setDoc('שלום עולם ומלואו')
  at(7)
  runCommand('note:s1')
  await w(300)
  await type('ב')
  await esc()
  n = notes()
  r.mid = { markAt: n[0]?.p, caret: v.state.selection.from }
  // ביאור ריק
  setDoc('שלום עולם')
  at(4)
  runCommand('note:s1')
  await w(300)
  await esc()
  r.emptyRemoved = notes().length === 0
  app.meta.settings.keepEmptyNotes = true
  setDoc('שלום עולם')
  at(4)
  runCommand('note:s1')
  await w(300)
  await esc()
  r.emptyKept = notes().length === 1
  app.meta.settings.keepEmptyNotes = false
  // מקונן ושביל
  setDoc('שלום עולם')
  at(4)
  runCommand('note:s1')
  await w(300)
  await type('חיצוני')
  runCommand('note:s2')
  await w(400)
  r.nestedFocus = !!editor()
  await type('פנימי')
  r.crumb = [...document.querySelectorAll('.np-sys')]
    .map(x => x.textContent.trim())
    .filter(Boolean)
    .slice(0, 2)
  await esc()
  await esc()
  n = notes()
  r.nested = { outer: n[0]?.text, kids: n[0]?.kids, count: n.length }
  out[mode] = r
}
// מעבר וביטול (במצב popup)
for (const s of app.meta.systems) s.edit = 'popup'
if (app.meta.settings) app.meta.settings.noteEdit = 'popup'
setDoc('אחת שתיים שלוש ארבע')
for (const o of [14, 9, 3]) {
  at(o)
  runCommand('note:s1')
  await w(200)
  await type('ב' + o)
  await esc()
}
at(0)
runCommand('note_next')
await w(300)
const a1 = app.activeInner?.node?.textContent
runCommand('note_next')
await w(300)
const a2 = app.activeInner?.node?.textContent
runCommand('note_prev')
await w(300)
const a3 = app.activeInner?.node?.textContent
runCommand('note_delete')
await w(300)
const afterDel = notes().map(x => x.text)
await esc()
undo(v.state, v.dispatch)
await w(200)
const afterUndo = notes().map(x => x.text)
out.nav = { a1, a2, a3, afterDel, afterUndo }
return out
