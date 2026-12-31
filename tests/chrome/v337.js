// טורים שנגמרים בדיוק באותו גובה (פריסת הדפסה), הגדרה לחזרה להתנהגות הקודמת, כותרת "בתוך הטור",
// ושמירה ל־Word בלי מעבר מקטע לאיזון בלבד (רק היכן שמספר הטורים משתנה)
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
const { colBottoms } = await import('ky/src/ui/pages/pagewrite/colbal.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const o = {}
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const p = t => S.nodes.paragraph.create({ id: newId() }, S.text(t)),
  h = (t, l = 1) => S.nodes.heading.create({ id: newId(), level: l }, S.text(t))
const kids = () => [
  h('פרק ראשון'),
  p(long.repeat(3)),
  p(long.repeat(2)),
  p(long),
  p(long.repeat(4)),
  h('פרק שני'),
  p(long.repeat(2)),
  p(long),
  p(long.repeat(3)),
  p(long.repeat(5))
]
const meta = PL.applyNewDocLayout(M.newDocMeta('טורים'))
meta.layout.body.columns = 2
meta.styles.heading[1] = { ...meta.styles.heading[1], cols: 1 }
F.addTab(F.makeTab(S.nodes.doc.create(null, kids()), meta))
app.ui.writeLayout('pages')
await w(3000)
const pw = app.pageWrite,
  css = () => document.getElementById('pw-colbal-css')?.textContent || ''
const spread = B => Math.max(0, ...B.map(c => (c.length > 1 ? Math.max(...c) - Math.min(...c) : 0)))
o.on = !!pw.colInfo && pw.colInfo.n === 2
// האיזון המדויק – אחרי "יישור טורים" (בזמן הכתיבה בלי איזון)
o.noneWhileTyping = css() === ''
await (await import('ky/src/ui/pages/colalign.js')).alignColumns()
await w(500)
const after = colBottoms(app.view.dom, 2)
o.rules = css().length > 0
o.equal = spread(after) <= 1
// בלי התיקון – הדפדפן לבד משאיר הפרש
const keep = css()
document.getElementById('pw-colbal-css').textContent = ''
o.browserUneven = spread(colBottoms(app.view.dom, 2)) > 5
document.getElementById('pw-colbal-css').textContent = keep
// לא חל במצב מדידה (העימוד לא משתנה)
o.notInMeasure = keep.split('\n').every(r => r.startsWith('.pw-on:not(.pw-measure)') && r.includes(',.pw-print-cols>'))
// ההגדרה: false – בלי תיקון
app.meta.settings.colExact = false
app.metaChanged()
await w(2500)
o.settingOff = css() === '' && spread(colBottoms(app.view.dom, 2)) > 5
delete app.meta.settings.colExact
app.metaChanged()
await w(2500)
o.settingBack = css().length > 0 && spread(colBottoms(app.view.dom, 2)) <= 1
o.heights = pw.pages.every(pg => pg.fill == null || pg.fill >= 0)
// חלון טורים – תיבת הסימון
const { columnsDialog } = await import('ky/src/ui/dialogs/columns.js')
columnsDialog()
await w(200)
o.dlgCheck = [...document.querySelectorAll('.dlg button')].some(b => /יישור טורים/.test(b.textContent))
document.querySelector('.dlg-close, .modal .close')?.click()
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
await w(100)
// Word: גוף בשני טורים – מקטע אחד, בלי מעבר איזון בסוף
const m1 = PL.applyNewDocLayout(M.newDocMeta('וורד'))
m1.layout.body.columns = 2
const b1 = await exportDOCX(S.nodes.doc.create(null, [p(long.repeat(6)), p(long.repeat(6))]), m1, {}).blob.arrayBuffer()
const s1 = new XMLSerializer().serializeToString(await zipParts(b1)('word/document.xml'))
o.wordOneSect =
  (s1.match(/<w:sectPr/g) || []).length === 1 && !/w:val="continuous"/.test(s1) && /<w:cols[^>]*w:num="2"/.test(s1)
// כותרות ברוחב מלא: מעברים רק היכן שמספר הטורים משתנה (4), ובקריאה חוזרת – אותם טורים
const b2 = await exportDOCX(S.nodes.doc.create(null, kids()), meta, {}).blob.arrayBuffer()
const s2 = new XMLSerializer().serializeToString(await zipParts(b2)('word/document.xml'))
o.wordChanges = (s2.match(/<w:sectPr/g) || []).length === 4
const r2 = await readDocx(b2)
const sb = []
r2.doc.forEach(n => {
  if (n.type.name === 'section_break') sb.push(n.attrs)
})
// קובץ של רושם: טורי הגוף חוזרים מההגדרות השמורות, בלי מעבר מקטע כפול בתחילת החיבור (io/docx/styleecho.js)
o.wordBack = sb.length === 0 && r2.ktMeta?.layout?.body?.columns === 2
// סגנון כותרת: "בתוך הטור"
o.errs = errs.length ? errs.slice(0, 3).join(' | ') : 0
return o
