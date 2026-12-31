// הזחת שורה שנייה לא נעלמת כשמקלידים בפסקה שאחריה; בתצוגת "כתיבה ועימוד" עם סרגל קומפקטי הדף שומר על השוליים העליונים (הכותרת הרצה לא עולה על הטקסט)
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const errs = []
const oe = console.error
console.error = (...a) => {
  errs.push(a.join(' '))
  oe(...a)
}
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const o = {}
F.addTab(
  F.makeTab(
    S.nodes.doc.create(null, [
      S.nodes.paragraph.create({ id: newId(), indent2: true }, S.text(long + long)),
      S.nodes.paragraph.create({ id: newId() }, S.text('פסקה'))
    ]),
    newDocMeta('הזחה')
  )
)
await w(800)
const p1 = () => app.view.dom.querySelector('p')
o.before = p1().classList.contains('smart-indent')
const v = app.view
const end = v.state.doc.content.size - 1
for (const ch of ' ועוד מילים') v.dispatch(v.state.tr.insertText(ch, end + 0))
await w(400)
for (let i = 0; i < 5; i++) {
  const e = v.state.doc.content.size - 1
  v.dispatch(v.state.tr.insertText('א', e))
}
await w(400)
o.afterTyping = p1().classList.contains('smart-indent')
// כתיבה ועימוד + סרגל קומפקטי
const was = document.body.classList.contains('compact-ribbon')
document.body.classList.add('compact-ribbon')
F.addTab(
  F.makeTab(
    S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: newId() }, S.text('והנה'))]),
    PL.applyNewDocLayout(newDocMeta('חיבור'))
  )
)
await w(800)
app.prefs.newDocLayout = 'print'
app.ui.writeLayout('pages')
await w(800)
app.ui.setTemplate('mb')
await w(1800)
const pp = document.querySelector('.paper.pw-on')
o.split = !!document.querySelector('.split')
o.padTop = pp
  ? Math.abs(parseFloat(getComputedStyle(pp).paddingTop) - (app.meta.layout.page.top * 96) / 25.4) < 1
  : null
if (!was) document.body.classList.remove('compact-ribbon')
o.errs = errs.length ? errs.slice(0, 3).join(' | ') : 0
return o
