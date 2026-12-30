// מצב קריאה, רשימת הביטולים, רמזי המקשים (Alt), הסרגל האנכי ומעבר בין אזורי החלון
const { app } = await import('ky/src/ctx.js')
const { runCommand, shortcutMap } = await import('ky/src/commands.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const { undoSteps } = await import('ky/src/editor/undolist.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const o = {}
await app.file.newDoc('plain')
await wait(500)
const v = app.view
const P = text => N.paragraph.create({ id: newId() }, text ? schema.text(text) : null)
v.dispatch(
  v.state.tr.replaceWith(
    0,
    v.state.doc.content.size,
    Array.from({ length: 40 }, () => P('שורה של טקסט לבדיקה. '.repeat(25)))
  )
)
await wait(1200)
const press = (key, more = {}, target = window) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }))
const shown = sel => !!document.querySelector(sel)?.getClientRects().length

// ---------- מצב קריאה ----------
const prefs = () => JSON.stringify(['view', 'writeLayout', 'zoom', 'spread', 'pageFit'].map(k => app.prefs[k]))
const kept = prefs(),
  size = v.state.doc.content.size
await runCommand('read_mode')
for (let i = 0; i < 80 && !/עמוד/.test(document.querySelector('.read-page')?.textContent || ''); i++) await wait(100)
await wait(300)
o.reading = [document.body.classList.contains('reading'), shown('.ribbon'), shown('.status'), shown('.read-bar')]
const page = () => Number(document.querySelector('.read-page').textContent.match(/\d+/)[0])
const first = page()
press('ArrowLeft')
const second = page()
press('ArrowRight')
o.turn = [first, second > first, page() === first]
press('End')
o.end = page() > second || page() === second
press('Home')
press('א')
document.body.dispatchEvent(new MouseEvent('click', { clientX: 5, clientY: 300, button: 0, bubbles: true }))
o.click = page() > first
press('Escape')
await wait(700)
o.left = [
  document.body.classList.contains('reading'),
  shown('.ribbon'),
  prefs() === kept,
  v.state.doc.content.size === size
]

// ---------- רשימת הביטולים ----------
await app.file.newDoc('plain')
await wait(500)
const w = app.view
const type = text => {
  for (const c of text) w.dispatch(w.state.tr.insertText(c))
}
type('שלום עולם')
w.dispatch(w.state.tr.setSelection(TextSelection.create(w.state.doc, 1, 5)))
runCommand('mark_bold')
runCommand('align_center')
o.steps = undoSteps()
document.querySelector('.qa-more').click()
await wait(80)
o.menu = [...document.querySelectorAll('.menu .undo-row')].map(m => m.textContent)
document.querySelectorAll('.menu .undo-row')[1].click()
await wait(100)
o.undone = [undoSteps(), w.state.doc.textContent, w.state.doc.child(0).attrs.align]
runCommand('redo')
o.redone = undoSteps().length
runCommand('undo')
runCommand('undo')
o.empty = [undoSteps().length, w.state.doc.textContent]

// ---------- רמזי מקשים ----------
const alt = async (more = {}) => {
  press('Alt', { altKey: true, ...more })
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', bubbles: true, cancelable: true }))
  await wait(120)
}
const tips = () => [...document.querySelectorAll('.keytips span')].filter(s => !s.hidden).map(s => s.textContent)
document.querySelector('.rtab[data-tab=home]').click()
await alt()
o.tabs = [tips().length > 8, tips().includes('ק'), new Set(tips()).size === tips().length]
const view = document.querySelectorAll('.rtab[data-tab]')
const letter = document.querySelector('.keytips') && tips()
o.viewTip = letter.includes('ת')
press('ת') // תצוגה
await wait(300)
o.body = [app.prefs.ribbonTab, tips().length > 10, new Set(tips()).size === tips().length]
press('Escape')
o.backToTabs = tips().includes('ק')
press('Escape')
o.closed = tips().length
press('Alt', { altKey: true })
press('Shift', { altKey: true, shiftKey: true })
await alt({ shiftKey: true }) // Alt+Shift – החלפת שפה
o.altShift = tips().length
press('Alt', { altKey: true })
press('n', { altKey: true, code: 'KeyN' })
window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', bubbles: true }))
o.altLetter = tips().length
document.querySelectorAll('.dlg-back').forEach(d => d.remove())
app.prefs.keyTips = false
await alt()
o.off = tips().length
app.prefs.keyTips = true
o.tabCount = view.length > 8

// ---------- סרגל אנכי ----------
app.prefs.ruler = true
app.emit('ribbon')
await wait(400)
const ruler = document.querySelector('.vruler'),
  top = app.meta.layout.page.top
o.ruler = [!ruler.hidden, ruler.querySelectorAll('.vruler-h').length]
const handle = ruler.querySelector('[data-edge=top]'),
  y = handle.getBoundingClientRect().top + 3
const at = clientY => ({ clientX: 5, clientY, button: 0, pointerId: 1, bubbles: true })
handle.dispatchEvent(new PointerEvent('pointerdown', at(y)))
handle.dispatchEvent(new PointerEvent('pointermove', at(y + 37.8)))
o.tip = document.querySelector('.vruler-tip').textContent
handle.dispatchEvent(new PointerEvent('pointerup', at(y + 37.8)))
await wait(500)
o.margin = app.meta.layout.page.top - top
runCommand('undo')
await wait(300)
o.marginBack = app.meta.layout.page.top === top
app.prefs.ruler = false
app.emit('ribbon')
await wait(200)
o.rulerOff = ruler.hidden

// ---------- אזורי החלון ----------
app.ui.sidePane('struct')
await wait(300)
app.view.focus()
const where = () => ['.editor-pane', '.outline', '.status', '.ribbon-tabs'].find(s => document.activeElement.closest(s))
o.panes = [shortcutMap()['Shift-F6']]
for (let i = 0; i < 4; i++) {
  runCommand('next_pane')
  o.panes.push(where())
}
app.ui.toggleOutline()
return o
