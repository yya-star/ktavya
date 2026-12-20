// שולחן הביאורים: סינון לפי מערכת, חיפוש בלי תלות בניקוד, "רק ריקים", עריכה בכרטיס נכתבת לחיבור וחוזרת ב־Undo,
// Tab / Shift+Tab / Ctrl+Enter בין כרטיסים, Esc חוזר למקום בגוף, "הגוף לצד"
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { example } = await import('ky/src/doc/examples.js')
const e = example('writing')
F.addTab(F.makeTab(e.doc, e.meta))
app.prefs.deskSys = ''
app.ui.setView('notes')
await w(900)
const out = {}
const cards = () => [...document.querySelectorAll('.desk-card')].filter(c => !c.classList.contains('hidden'))
const head = document.querySelector('.desk-head')
out.total = cards().length
out.count = document.querySelector('.desk-count')?.textContent
const sel = head.querySelector('select')
sel.value = app.meta.systems[1].id
sel.dispatchEvent(new Event('change'))
await w(400)
out.bySys = [cards().length, new Set(cards().map(c => c.querySelector('.desk-sys').textContent)).size]
const sel2 = document.querySelector('.desk-head select')
sel2.value = ''
sel2.dispatchEvent(new Event('change'))
await w(400)
const q = document.querySelector('.desk-q')
const firstWord = cards()[0].querySelector('.note-editor').textContent.trim().split(/\s+/)[0]
q.value = firstWord.replace(/(.)/, '$1ָ')
q.dispatchEvent(new Event('input'))
await w(400)
out.searchNikud = cards().length > 0 && cards().length <= out.total
q.value = ''
q.dispatchEvent(new Event('input'))
await w(300)
const emptyChk = [...document.querySelectorAll('.desk-head .desk-chk input')][0]
emptyChk.click()
await w(200)
out.onlyEmpty = cards().length
emptyChk.click()
await w(200)
// עריכה בכרטיס
const ed = cards()[0].querySelector('.note-editor')
ed.focus()
await w(150)
const sel0 = window.getSelection()
sel0.selectAllChildren(ed)
sel0.collapseToEnd()
document.execCommand('insertText', false, ' נוסף בשולחן')
await w(300)
let found = false
app.view.state.doc.descendants(n => {
  if (n.type.name === 'note' && n.textContent.endsWith('נוסף בשולחן')) found = true
})
out.editWritten = found
const { undo } = await import('prosemirror-history')
undo(app.view.state, app.view.dispatch)
await w(300)
found = false
app.view.state.doc.descendants(n => {
  if (n.type.name === 'note' && n.textContent.endsWith('נוסף בשולחן')) found = true
})
out.undone = !found
// ניווט
const idx = () => cards().findIndex(c => c.contains(document.activeElement))
cards()[0].querySelector('.note-editor').focus()
await w(100)
document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
await w(200)
out.tab = idx()
document.activeElement.dispatchEvent(
  new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true })
)
await w(200)
out.ctrlEnter = idx()
document.activeElement.dispatchEvent(
  new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
)
await w(200)
out.shiftTab = idx()
// הגוף לצד
const bodyChk = [...document.querySelectorAll('.desk-head .desk-chk')]
  .find(l => /הגוף לצד/.test(l.textContent))
  ?.querySelector('input')
if (bodyChk) {
  if (!bodyChk.checked) bodyChk.click()
  await w(400)
  out.body = [
    getComputedStyle(document.querySelector('.desk-body')).display !== 'none',
    document.querySelectorAll('.desk-ref').length > 0
  ]
}
// Esc → לגוף
const id = cards()[1].dataset.nid || null
cards()[1].querySelector('.note-editor').focus()
await w(100)
document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
await w(500)
out.esc = app.prefs.view
return out
