// הסרגל: סמני ההזחה בגרירה (טרנזקציה אחת), השוליים והרווח בין הטורים, הצגה והסתרה
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const F = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
app.ui.writeLayout?.('pages')
await wait(300)
const N = schema.nodes
const meta = newDocMeta('סרגל')
meta.settings.printLayout = true
const paras = [0, 1, 2].map(i =>
  N.paragraph.create({ id: 'p' + i }, schema.text('שורה של טקסט לבדיקת הסרגל '.repeat(8)))
)
F.addTab(F.makeTab(N.doc.create(null, paras), meta))
await wait(1500)
if (app.prefs.ruler === false) runCommand('view_ruler')
const v = app.view
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3)))
await wait(300)
const ruler = document.querySelector('.ruler')
o.shown = !ruler.hidden
o.handles = ['first', 'start', 'both', 'end', 'margin-r', 'margin-l'].every(k => ruler.querySelector('.ruler-' + k))
const MM = 96 / 25.4
const drag = async (sel, dx) => {
  const h = ruler.querySelector(sel)
  const r = h.getBoundingClientRect()
  const x = r.left + r.width / 2,
    y = r.top + 2
  const opt = (cx, t) => ({ clientX: cx, clientY: y, button: 0, pointerId: 1, bubbles: true })
  h.dispatchEvent(new PointerEvent('pointerdown', opt(x)))
  h.dispatchEvent(new PointerEvent('pointermove', opt(x + dx / 2)))
  h.dispatchEvent(new PointerEvent('pointermove', opt(x + dx)))
  const tip = ruler.querySelector('.ruler-tip').textContent
  h.dispatchEvent(new PointerEvent('pointerup', opt(x + dx)))
  await wait(400)
  return tip
}
const scale = () => {
  const p = document.querySelector('.paper')
  return p.getBoundingClientRect().width / p.offsetWidth
}
const attrs = () => app.view.state.doc.child(0).attrs
// כל הפסקה 1 ס״מ פנימה (בכתב מימין לשמאל – שמאלה)
o.bothTip = await drag('.ruler-both', -10 * MM * scale())
o.both = [attrs().indent > 0, attrs().firstIndent]
o.otherPara = app.view.state.doc.child(1).attrs.indent
undo(app.view.state, app.view.dispatch)
await wait(300)
o.undone = attrs().indent
// שורה ראשונה
await drag('.ruler-first', -8 * MM * scale())
o.first = attrs().firstIndent > 0
// הזחה מהסוף
await drag('.ruler-end', 6 * MM * scale())
o.end = attrs().indentEnd > 0
// השוליים מימין
const inner0 = app.meta.layout.page.inner
o.marginTip = await drag('.ruler-margin-r', -5 * MM * scale())
o.margin = Math.round((app.meta.layout.page.inner - inner0) * 2) / 2
// טורים: הרווח
app.meta.layout.body.columns = 2
app.meta.layout.body.colGap = 4
app.editorHooks?.metaChanged?.() ?? (await import('ky/src/ctx/editor.js')).editorHooks.metaChanged()
await wait(1500)
v.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, 3)))
await wait(400)
o.gapBand = !!ruler.querySelector('.ruler-gap')
const gap = ruler.querySelector('.ruler-gap')
if (gap) {
  const r = gap.getBoundingClientRect(),
    y = r.top + 2,
    x = r.left + 1
  const opt = cx => ({ clientX: cx, clientY: y, button: 0, pointerId: 1, bubbles: true })
  gap.dispatchEvent(new PointerEvent('pointerdown', opt(x)))
  gap.dispatchEvent(new PointerEvent('pointermove', opt(x - 2 * MM * scale())))
  gap.dispatchEvent(new PointerEvent('pointerup', opt(x - 2 * MM * scale())))
  await wait(300)
}
o.gap = app.meta.layout.body.colGap > 4
// הסתרה
runCommand('view_ruler')
await wait(600)
o.hidden = ruler.hidden
runCommand('view_ruler')
return o
