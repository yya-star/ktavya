// טורים לפסקה (docs/COLUMNS-PLAN.md): פסקה בשלושה טורים בתוך חיבור בשני טורים – בפריסת הדפסה רואים 3 ו־2,
// הכפתורים חלים על הפסקה שבסמן, תווית בשוליים, הייצוא ל־Word נותן מעברים רק היכן שמספר הטורים משתנה, ועמודי הספר תואמים.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
app.prefs.newDocLayout = 'print'
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { runCommand } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
const { exportDOCX } = await import('ky/src/io/export.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { colsFor } = await import('ky/src/doc/sections.js')
const o = {}
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const p = t => S.nodes.paragraph.create({ id: newId() }, S.text(t))
const meta = PL.applyNewDocLayout(M.newDocMeta('טורים לפסקה'))
meta.layout.body.columns = 2
F.addTab(
  F.makeTab(
    S.nodes.doc.create(null, [p(long.repeat(4)), p(long.repeat(5)), p(long.repeat(3)), p(long.repeat(4))]),
    meta
  )
)
app.ui.writeLayout('pages')
await w(3000)
const v = app.view
// הכפתור "שלושה טורים" על הפסקה השנייה בלבד
let pos2 = 0
v.state.doc.forEach((n, pos, i) => {
  if (i === 1) pos2 = pos
})
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos2 + 3)))
runCommand('cols_3')
await w(2500)
const attrs = []
v.state.doc.forEach(n => attrs.push(n.attrs.cols))
o.attrs = attrs.join(',')
const blocks = [...v.dom.children].filter(e => e.dataset.bid)
o.ownCount = getComputedStyle(blocks[1]).columnCount
o.containerCount = getComputedStyle(v.dom).columnCount
o.ownClass = blocks[1].classList.contains('pw-own')
// הטקסט בפסקה השנייה באמת בשלושה טורים: שלוש עמדות אופקיות שונות של שורות
const xs = new Set()
{
  const rg = document.createRange()
  rg.selectNodeContents(blocks[1])
  for (const r of rg.getClientRects()) if (r.width > 20) xs.add(Math.round(r.right / 10))
}
o.threeCols = xs.size >= 3
// התווית רק כשהפסקה נבחרה (בחירה של טקסט): סמן בלי בחירה – אין תווית; בחירה בפסקה – יש
{
  const { TextSelection: TS } = await import('prosemirror-state')
  const start = v.state.doc.child(0).nodeSize,
    end = start + v.state.doc.child(1).nodeSize - 1
  v.dispatch(v.state.tr.setSelection(TS.create(v.state.doc, start + 2)))
  await w(200)
  const caretOnly = v.dom.querySelectorAll('.cols-tag').length
  v.dispatch(v.state.tr.setSelection(TS.create(v.state.doc, start + 1, end)))
  await w(200)
  o.tag = v.dom.querySelector('.cols-tag')?.dataset.label
  o.tagOnlySelected = caretOnly === 0 && v.dom.querySelectorAll('.cols-tag').length === 1
  // תפריט העכבר הימני: "טורים" ו"הוספת ביאור" כתפריטי משנה
  const r = blocks[1].getBoundingClientRect()
  blocks[1].dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 30, clientY: r.top + 8 })
  )
  await w(200)
  const labels = () => [...document.querySelectorAll('.menu .mi')].map(x => x.textContent.trim())
  const first = labels()
  o.menuHasSubs =
    first.includes('טורים ◂') && first.includes('הוספת ביאור ◂') && !first.some(t => t.startsWith('ביאור · '))
  ;[...document.querySelectorAll('.menu .mi')].find(x => x.textContent.trim() === 'טורים ◂')?.click()
  await w(200)
  o.colsSub = labels().filter(t => /טור/.test(t))
  document.querySelector('.menu')?.remove()
  v.dispatch(v.state.tr.setSelection(TS.create(v.state.doc, start + 2)))
  await w(100)
}
// הכפתור "שני טורים" על אותה פסקה = כמו החיבור (null)
runCommand('cols_2')
await w(300)
o.backToNull = v.state.doc.child(1).attrs.cols === null
runCommand('cols_3')
await w(2000)
// עמודי הכתיבה: לא נשבר
o.pages = app.pageWrite.pages.length >= 1 && app.pageWrite.pages.every(pg => pg.fill == null || pg.fill >= 0)
// עמודי הספר (records) – אותו מספר טורים לבלוק
o.bookCols = [...Array(v.state.doc.childCount).keys()].map(i => colsFor(app.meta, v.state.doc.child(i), null)).join(',')
// Word: 2 → 3 → 2 = שלושה מקטעים, האמצעי בשלושה טורים
const b = await exportDOCX(v.state.doc, app.meta, {}).blob.arrayBuffer()
const s = new XMLSerializer().serializeToString(await zipParts(b)('word/document.xml'))
o.wordSects = (s.match(/<w:sectPr/g) || []).length
o.word3 = /<w:cols[^>]*w:num="3"/.test(s)
o.errors = app.errors.length
return o
