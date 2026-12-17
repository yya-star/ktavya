// תמונה בעורך (הכנסה, סרגל, ידית גודל, מאפיינים, חיתוך), ליטוש עמוד, הפקה לדפוס
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { ImageView } = await import('ky/src/editor/imageview.js')
const { commands, runCommand } = await import('ky/src/commands.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const out = {}
const c = document.createElement('canvas')
c.width = 600
c.height = 300
const g = c.getContext('2d')
g.fillStyle = '#36c'
g.fillRect(0, 0, 600, 300)
const blob = await new Promise(r => c.toBlob(r, 'image/png'))
const file = new File([blob], 'a.png', { type: 'image/png' })
const v = app.view
{
  const { newId } = await import('ky/src/util.js')
  const P = t => schema.nodes.paragraph.create({ id: newId() }, schema.text(t))
  const txt = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה '.repeat(8)
  v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, [P(txt), P(txt), P(txt)]))
  const { TextSelection } = await import('prosemirror-state')
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 5)))
}
// הדבקת קובץ תמונה
const dt = new DataTransfer()
dt.items.add(file)
v.dom.focus()
const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
v.dom.dispatchEvent(ev)
await wait(400)
let img = null
v.state.doc.descendants((n, p) => {
  if (n.type.name === 'image' && !img) img = { n, p }
})
out.pasted = img ? [img.n.attrs.natW, img.n.attrs.natH, img.n.attrs.src.slice(0, 15)] : null
const fig = v.dom.querySelector('figure.img-ed')
out.selected = !!fig?.classList.contains('ProseMirror-selectednode')
out.bar = [...(fig?.querySelectorAll('.img-bar button') || [])].map(b => b.textContent).join(' ')
// ידית גודל: גרירה שמאלה בידית המערבית (תמונה במרכז → פי 2)
const h = fig.querySelector('.ih-w'),
  hb = h.getBoundingClientRect()
h.dispatchEvent(new PointerEvent('pointerdown', { clientX: hb.x + 5, clientY: hb.y + 5, bubbles: true }))
window.dispatchEvent(new PointerEvent('pointermove', { clientX: hb.x - 55, clientY: hb.y + 5 }))
window.dispatchEvent(new PointerEvent('pointerup', { clientX: hb.x - 55, clientY: hb.y + 5 }))
await wait(100)
img = null
v.state.doc.descendants((n, p) => {
  if (n.type.name === 'image' && !img) img = { n, p }
})
out.widthAfterDrag = img.n.attrs.width
// סרגל: עטיפה, עיגון
v.dom.querySelector('figure.img-ed .img-bar button:nth-child(4)').click()
await wait(50)
img = null
v.state.doc.descendants((n, p) => {
  if (n.type.name === 'image' && !img) img = { n, p }
})
out.afterWrap = [img.n.attrs.wrap, img.n.attrs.align]
// מאפיינים + חיתוך דרך הדיאלוג
await runCommand('image_crop')
await wait(400)
const dlg = document.querySelector('.dlg')
out.dialog = !!dlg?.querySelector('.imgd-crop img')
const ins = dlg.querySelectorAll('.imgd-cropn input')
ins[0].value = 10
ins[0].dispatchEvent(new Event('input'))
ins[3].value = 20
ins[3].dispatchEvent(new Event('input'))
dlg.querySelector('input[type=text]').value = 'כיתוב מהדיאלוג'
dlg.querySelector('input[type=text]').dispatchEvent(new Event('input'))
out.preview = !!dlg.querySelector('.imgd-prev .imgbox.crop')
;[...dlg.querySelectorAll('.dlg-foot button')].find(b => b.textContent === 'אישור').click()
await wait(100)
img = null
v.state.doc.descendants((n, p) => {
  if (n.type.name === 'image' && !img) img = { n, p }
})
out.afterDialog = [img.n.attrs.cropT, img.n.attrs.cropL, img.n.attrs.caption]
// Undo מחזיר
out.undoable = commands.has('undo')
// ליטוש: הסמן בפסקה הראשונה
const { TextSelection } = await import('prosemirror-state')
let pp = null
v.state.doc.forEach((n, p) => {
  if (!pp && n.type.name === 'paragraph' && n.textContent.length > 20) pp = p
})
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pp + 3)))
await runCommand('pl_break')
await runCommand('pl_keep')
await runCommand('pl_nudge')
await runCommand('pl_tighter')
await wait(200)
const pn = v.state.doc.nodeAt(pp)
out.polish = [pn.attrs.breakBefore, pn.attrs.keepTogether, pn.attrs.nudge, pn.attrs.track]
const pdom = v.nodeDOM(pp)
out.polishDom = [pdom.dataset.break, pdom.dataset.keep, getComputedStyle(pdom, '::before').content]
await runCommand('pl_clear')
await wait(100)
const pn2 = v.state.doc.nodeAt(pp)
out.cleared = [pn2.attrs.breakBefore, pn2.attrs.track]
// הפקה לדפוס: מחליפים את window.print
let printed = 0
window.print = () => {
  printed++
}
app.ui.setView?.('split')
await wait(300)
await app.pv.print({ bleed: 3, marks: true })
await wait(300)
const sheets = document.querySelectorAll('#print-root .press-sheet')
out.press = [
  printed,
  sheets.length,
  document.querySelector('#print-root style').textContent.slice(0, 40),
  sheets[0]?.querySelectorAll('.crop-mark').length,
  sheets[0]?.querySelector('.press-info')?.textContent
]
return out
