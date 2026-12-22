// Enter בסוף פסקה ממשיך את העיצוב (הזחת שורה שנייה, שורה אחרונה במרכז), אבל לא אות פתיחה;
// בזמן ההקלדה השורה האחרונה לא ממורכזת, וכשהסמן יוצא מהפסקה – כן.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const doc = S.nodes.doc.create(null, [
  S.nodes.paragraph.create(
    { id: newId(), indent2: true, lastCenter: true, dropcap: 3, align: 'justify' },
    S.text(long.repeat(3))
  )
])
F.addTab(F.makeTab(doc, M.newDocMeta('המשך עיצוב')))
app.ui.setView('write')
await w(800)
const v = app.view,
  o = {}
v.dispatch(v.state.tr.setSelection(TextSelection.atEnd(v.state.doc)))
v.focus()
const key = k => v.someProp('handleKeyDown', f => f(v, new KeyboardEvent('keydown', { key: k, bubbles: true })))
key('Enter')
await w(100)
const a = v.state.doc.child(1).attrs
o.carried = {
  indent2: a.indent2,
  lastCenter: a.lastCenter,
  align: a.align,
  dropcap: a.dropcap,
  newId: a.id !== v.state.doc.child(0).attrs.id
}
// הקלדה בפסקה החדשה
for (const ch of (long + long).split('')) v.dispatch(v.state.tr.insertText(ch))
await w(100)
const dom = i => v.nodeDOM(v.state.doc.resolve(0).posAtIndex?.(i) ?? 0)
const second = v.dom.children[1]
o.typing = second.classList.contains('ky-typing') && getComputedStyle(second).textAlignLast !== 'center'
o.firstCentered = getComputedStyle(v.dom.children[0]).textAlignLast === 'center'
// הסמן יוצא מהפסקה
v.dispatch(v.state.tr.setSelection(TextSelection.atStart(v.state.doc)))
await w(100)
o.afterLeave = getComputedStyle(v.dom.children[1]).textAlignLast
o.errors = app.errors.length
return o
