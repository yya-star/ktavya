// עיצוב בסיסי כמו ב־Word – ריווח שורות, רווח לפני/אחרי, הזחות, הגדלת גופן, מברשת עיצוב, ¶, וצורת המפרשים
const { app } = await import('ky/src/ctx.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { schema } = await import('ky/src/doc/schema.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const out = {}
const v = app.view
// חיבור קטן: שלוש פסקאות
const P = t => schema.nodes.paragraph.create({ id: 'p' + Math.random().toString(36).slice(2, 7) }, schema.text(t))
v.dispatch(
  v.state.tr.replaceWith(0, v.state.doc.content.size, [
    P('פסקה ראשונה של בדיקה עם כמה מילים'),
    P('פסקה שנייה של בדיקה'),
    P('פסקה שלישית')
  ])
)
const sel = (a, b = a) => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, a, b)))
const attrs = i => {
  const n = v.state.doc.child(i)
  const a = {}
  for (const k of ['lineHeight', 'lineExact', 'spaceBefore', 'spaceAfter', 'indent', 'firstIndent', 'style', 'align'])
    if (n.attrs[k] != null) a[k] = n.attrs[k]
  return a
}
const lh = i => getComputedStyle(v.dom.children[i]).lineHeight
sel(3)
out.lhStyle = lh(0)
for (const id of ['ls_1', 'ls_1_15', 'ls_1_5', 'ls_2']) {
  runCommand(id)
  out[id] = [attrs(0).lineHeight, lh(0), commands.get(id).active(v.state)]
}
runCommand('ls_style')
out.lsStyle = [attrs(0), lh(0)]
// רווח לפני / אחרי
runCommand('space_before')
out.sb1 = attrs(0)
runCommand('space_before')
out.sb2 = attrs(0)
runCommand('space_after')
out.sa1 = attrs(0)
runCommand('space_after')
out.sa2 = attrs(0)
runCommand('space_none')
out.sn = attrs(0)
// הזחות
runCommand('indent_more')
runCommand('indent_more')
out.ind = attrs(0)
runCommand('indent_less')
out.ind2 = attrs(0)
runCommand('first_indent')
out.fi = attrs(0)
runCommand('hanging_indent')
out.hang = [attrs(0), getComputedStyle(v.dom.children[0]).textIndent]
runCommand('hanging_indent')
out.hangOff = attrs(0)
// גופן: הגדלה והקטנה
sel(1, 6)
runCommand('font_grow')
runCommand('font_grow')
const sm = () => {
  const m = v.state.doc.nodeAt(2).marks.find(m => m.type.name === 'size')
  return m && m.attrs.pt
}
out.grow = sm()
runCommand('font_shrink')
out.shrink = sm()
// מברשת עיצוב: הדגשה מפסקה ראשונה לשנייה
sel(1, 6)
runCommand('mark_bold')
sel(2)
runCommand('format_painter')
out.painterOn = !!app.painterOn
const p2 = v.state.doc.child(0).nodeSize
sel(p2 + 1, p2 + 6)
document.querySelector('.ProseMirror').dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
await wait(50)
out.painted = v.state.doc
  .nodeAt(p2 + 2)
  .marks.map(m => m.type.name + (m.attrs.pt ? ':' + m.attrs.pt : ''))
  .sort()
out.painterOff = !app.painterOn
// ¶
runCommand('show_marks')
out.marks = [document.body.classList.contains('show-marks'), getComputedStyle(v.dom.children[0], '::after').content]
runCommand('show_marks')
// ריווח מדויק דרך חלון הפסקה
sel(p2 + 2)
runCommand('para_dialog')
await wait(100)
const dlg = document.querySelector('.dlg')
const selects = [...dlg.querySelectorAll('select')]
const ls = selects.find(s => [...s.options].some(o => o.value === 'exact'))
out.lsOptions = [...ls.options].map(o => o.textContent)
ls.value = 'exact'
ls.dispatchEvent(new Event('change'))
const n = ls.parentElement.querySelector('input')
n.value = '18'
n.dispatchEvent(new Event('change'))
;[...dlg.querySelectorAll('.dlg-foot button')].find(b => b.textContent === 'החלה').click()
await wait(50)
out.exact = [attrs(1), lh(1)]
// עדכון הסגנון לפי הפסקה
sel(p2 + 2)
runCommand('para_dialog')
await wait(100)
const d2 = document.querySelector('.dlg')
out.updBtn = [...d2.querySelectorAll('.dlg-foot button')].map(b => b.textContent)
document.querySelector('.dlg-x').click()
// סרגל: ריווח בבית
app.prefs.ribbonTab = 'home'
app.emit('ribbon')
await wait(50)
const b = document.querySelector('.ribbon [data-k=lh]')
b.click()
await wait(50)
out.lhMenu = [...document.querySelectorAll('.menu .mi')].map(x => x.textContent.trim())
document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
document.querySelector('.menu')?.remove()
// A command can be either a standalone button or part of the compact ribbon menu.
out.homeCmds = [
  ...new Set(
    [...document.querySelectorAll('.ribbon [data-cmd],.ribbon [data-menu-items]')]
      .flatMap(x => (x.dataset.cmd ? [x.dataset.cmd] : x.dataset.menuItems.split(' ')))
      .filter(c => /font_|indent|show_marks|painter/.test(c))
  )
].sort()
// צורת המפרשים
runCommand('notes_form')
await wait(100)
const f = document.querySelector('.dlg')
out.nfTitle = f.querySelector('h2').textContent
out.nfCards = [...f.querySelectorAll('.nf-card')].map(c => c.dataset.sec)
const card = f.querySelector('.nf-card[data-sec=x1]')
const sec = () => app.meta.layout.sections.find(s => s.id === 'x1'),
  sys = () => app.meta.systems.find(s => sec().systems.includes(s.id))
out.before = [sec().runIn, sec().lead, sys().markFmt, sys().labelFmt]
const click = (name, val) => {
  const r = document.querySelector(`.nf-card[data-sec=x1] input[name="${name}-x1"][value="${val}"]`)
  r.checked = true
  r.dispatchEvent(new Event('change'))
}
click('ri', '0')
out.sep = sec().runIn
click('ri', '1')
click('mk', 'none')
out.none = [sec().runIn, sec().lead, sys().markFmt, sys().labelFmt, sys().savedMarkFmt]
click('mk', 'lead')
out.lead = [sys().markFmt, sys().labelFmt]
click('mk', 'full')
out.full = [sys().markFmt, sys().labelFmt]
out.prev = document.querySelector('.nf-card[data-sec=x1] .nf-prev').textContent.slice(0, 80)
document.querySelector('.dlg-x').click()
runCommand('undo')
runCommand('undo')
runCommand('undo')
runCommand('undo')
runCommand('undo')
out.undone = [sec().runIn, sys().markFmt, sys().labelFmt]
return out
