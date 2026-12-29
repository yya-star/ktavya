// פריסת הדפסה כמו Word – מרחק כותרת עליונה ותחתונה מקצה הדף, כותרת גבוהה דוחפת את הטקסט, אותם ערכים בשמירה ל־Word ובפתיחה ממנו; שינוי שם מערכת בכל העימודים
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const errs = []
const oe = console.error
console.error = (...a) => {
  errs.push(a.join(' '))
  oe(...a)
}
app.prefs.newDocLayout = 'print'
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { hfEdges } = await import('ky/src/doc/hfedges.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const MM = 96 / 25.4,
  o = {}
const meta = PL.applyNewDocLayout(M.newDocMeta('חיבור'))
o.newEdges = meta.layout.page.headerEdge === 12.5 && meta.layout.page.footerEdge === 7
o.oldDoc = hfEdges({ top: 20, bottom: 20 }).head === 9
F.addTab(
  F.makeTab(
    S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: newId() }, S.text('והנה בגמרא מבואר שהדין כך הוא'))]),
    meta
  )
)
app.ui.writeLayout('pages')
await w(1500)
const pg = () => document.querySelector('.paper.pw-on').getBoundingClientRect()
const head = () => [...document.querySelectorAll('.pw-head')].find(x => x.offsetParent).getBoundingClientRect()
const body = () => app.view.dom.querySelector('p').getBoundingClientRect()
o.headAt = Math.abs((head().top - pg().top) / MM - 12.5) < 0.6
const num = document.querySelector('.pw-end .pw-num.pl'),
  foot = num?.closest('.pw-end').querySelector('.pw-foot')
o.numAt = !!num && Math.abs((foot.getBoundingClientRect().bottom - num.getBoundingClientRect().bottom) / MM - 7) < 0.6
app.meta.layout.page.top = 8
app.meta.layout.page.bottom = 8
app.metaChanged()
await w(1200)
o.pushed = head().bottom <= body().top && (body().top - pg().top) / MM > 17
// Word
const { blob } = exportDOCX(app.view.state.doc, app.meta, {})
const buf = await blob.arrayBuffer()
const P = await zipParts(buf)
const dx = new XMLSerializer().serializeToString(await P('word/document.xml'))
o.docxHeader = /w:header="709"/.test(dx) && /w:footer="397"/.test(dx)
app.meta.layout.page.headerEdge = 20
const back = await readDocx(await exportDOCX(app.view.state.doc, app.meta, {}).blob.arrayBuffer())
const bp = back.meta?.layout?.page || back.layout?.page || back.page || {}
o.readBack = bp.headerEdge === 20 && bp.footerEdge === 7
// שם מערכת בכל העימודים
const m2 = M.newDocMeta('ש')
const sys = m2.systems.find(s => s.role === 'main')
M.switchTemplate(m2, 'mb')
M.switchTemplate(m2, 'regular')
M.renameSystem(m2, sys.id, 'פירוש שלי')
const secOf = L => L.sections.find(s => s.systems?.length === 1 && s.systems[0] === sys.id)
o.renameHere = secOf(m2.layout)?.title === 'פירוש שלי'
o.renameSaved = secOf(m2.layouts.mb)?.title === 'פירוש שלי'
M.switchTemplate(m2, 'gemara')
o.renameNew = !secOf(m2.layout) || secOf(m2.layout).title === 'פירוש שלי'
o.errs = errs.length ? errs.slice(0, 3).join(' | ') : 0
return o
