// טבלאות בפריסת הדפסה בשני טורים: טבלה קצרה עומדת שלמה בטור, וטבלה של יותר מחצי עמוד עומדת לרוחב הדף ונחתכת בין השורות.
// בכל מקרה אף עמוד לא גולש ולא נשאר ריק בגלל הטבלה, גם כשהיא גדלה או קטנה בעריכה
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { undo } = await import('prosemirror-history')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { services } = await import('ky/src/ctx/services.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const pw = services.pageWrite,
  o = {}
const text = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const para = n => S.nodes.paragraph.create({ id: newId() }, S.text(text.repeat(n)))
const cell = () => S.nodes.table_cell.create(null, S.nodes.paragraph.create({ id: newId() }, S.text(text)))
const row = () => S.nodes.table_row.create(null, [cell(), cell()])
const rows = n => Array.from({ length: n }, row)
const table = n => S.nodes.table.create({ id: newId() }, rows(n))
let passes = 0
const settle = async () => {
  for (let i = 0, same = 0, was = ''; i < 150 && same < 5; i++) {
    await w(80)
    const now = pw.pages.length + '/' + pw.lastMs
    if (now !== was) passes++
    same = now === was && !pw.redo && !pw.capFix ? same + 1 : 0
    was = now
  }
}
const look = () => {
  const H = pw.geom().H,
    ratio = pw.ratio()
  let top = pw.paper.getBoundingClientRect().top,
    over = 0
  for (const page of pw.pages) {
    const e = pw.pageEls.get(page.uid)
    if (Math.abs((e.foot.getBoundingClientRect().bottom - top) / ratio - H) > 1) over++
    top = e.gap.getBoundingClientRect().bottom
  }
  const t = app.view.dom.querySelector('table')
  return {
    over,
    wide: t.classList.contains('pw-span'),
    cut: t.querySelectorAll('tr.pw-row').length > 0,
    // עמוד שיותר משליש ממנו ריק, חוץ מהאחרון
    empty: pw.pages.slice(0, -1).filter(x => (x.fill || 0) > H / 3).length
  }
}
const open = async (before, count) => {
  const meta = PL.applyNewDocLayout(M.newDocMeta('טבלה'))
  meta.layout.body.columns = 2
  meta.settings.printLayout = true
  const kids = Array.from({ length: before }, () => para(4))
  kids.push(table(count), ...Array.from({ length: 14 }, () => para(4)))
  F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
  app.ui.writeLayout('pages')
  await w(500)
  passes = 0
  await settle()
}
await open(3, 3)
o.short = look()
// אותה טבלה סמוך לסוף העמוד: עוברת שלמה, ולא נחתכת
for (const n of [8, 9, 10]) {
  await open(n, 3)
  const x = look()
  o['near' + n] = [x.over, x.wide, x.cut]
}
await open(5, 60)
o.long = look()
o.fewPasses = passes <= 6
o.pages = pw.pages.length
// הטבלה מתקצרת בעריכה וחוזרת לטור; ביטול מחזיר אותה לרוחב הדף
const v = app.view
let at = null
v.state.doc.forEach((n, pos) => {
  if (n.type.name === 'table') at = { n, pos }
})
const keep = at.n.child(0).nodeSize + at.n.child(1).nodeSize
v.dispatch(v.state.tr.delete(at.pos + 1 + keep, at.pos + at.n.nodeSize - 1))
await w(400)
await settle()
o.shrunk = look()
undo(v.state, v.dispatch)
await w(400)
await settle()
o.grown = look()
o.samePages = pw.pages.length === o.pages
return o
