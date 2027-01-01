// השורה האחרונה במרכז בדפי הכתיבה של חיבור רושם: בטקסט, בכותרת ובביאורים שבתחתית. פריט ברשימה ותא בטבלה לא,
// והפסקה שמקלידים בה לא זזה. כיבוי, חיבור ישן ומסמך Word – בלי מרכוז.
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const words = n =>
  Array.from({ length: n }, (_, i) => ['המחבר', 'כותב', 'קטע', 'לדוגמה', 'במחברת'][(i * 3) % 5]).join(' ')
const para = (id, ...more) => S.nodes.paragraph.create({ id }, [S.text(words(41)), ...more])
const doc = () =>
  S.nodes.doc.create(null, [
    S.nodes.heading.create({ id: 'h', level: 2 }, S.text('כותרת קצרה')),
    para('p1', S.nodes.note.create({ id: 'n1', sys: 's1' }, S.text(words(33)))),
    para('p2'),
    S.nodes.ordered_list.create(null, S.nodes.list_item.create(null, para('li'))),
    para('p3')
  ])
const last = s => {
  const e = document.querySelector(s)
  return e ? getComputedStyle(e).textAlignLast : 'אין'
}
// ממתינים עד שהביאור מצויר בתחתית הדף
const drawn = async () => {
  for (let i = 0; i < 100 && !document.querySelector('.pw-notes .pw-txt'); i++) await wait(100)
  await wait(300)
}
const ed = '.editor-pane .ProseMirror.ky-doc'
const look = () => ({
  text: last(`${ed} > p`),
  heading: last(`${ed} > h2, ${ed} > h3`),
  list: last(`${ed} li p`),
  note: last('.pw-notes .pw-txt')
})
const open = async change => {
  const meta = applyNewDocLayout(newDocMeta('בדיקה'))
  change?.(meta)
  F.addTab(F.makeTab(doc(), meta))
  await drawn()
  return look()
}
await wait(500)
const o = { made: await open() }
// הקלדה בפסקה: השורה נשארת במקומה עד שעוברים לפסקה אחרת
const v = app.view
let at = 0
v.state.doc.descendants((n, pos) => void (n.attrs.id === 'p2' && (at = pos + n.nodeSize - 1)))
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at)))
v.dispatch(v.state.tr.insertText(' א'))
o.typing = [last(`${ed} p.ky-typing`)]
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 2)))
o.typing.push(document.querySelectorAll('p.ky-typing').length, last(`${ed} > p:nth-of-type(2)`))
// כיבוי בהגדרות חל מיד
app.meta.settings.basicLast = false
app.metaChanged()
await wait(600)
o.off = look()
o.old = await open(meta => delete meta.settings.basicLast)
o.word = await open(meta => (meta.word = {}))
// תבנית שנבחרה ממרכזת, ואז גם דפי הכתיבה
o.template = await open(meta => {
  meta.settings.basicLast = false
  meta.settings.plPaginate = 'template'
  meta.layout.body.lastCenter = meta.layout.body.lastHeads = true
})
return o
