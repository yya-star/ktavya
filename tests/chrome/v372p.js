// "עימוד בסיסי": חיבור בפריסת הדפסה מעומד במנוע העימוד התורני לפי נתוני פריסת ההדפסה – אזור לכל מערכת עם המפריד
// והשם שלה, שני טורים בחיבור חדש (טור אחד – כשנבחר, ובחיבור קיים), "ברצף" לפי המערכת (לא לפי מדורי התבנית); הבחירה ברשימה לא משנה את פריסת החיבור
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta, noteColsOf } = await import('ky/src/doc/model.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { basicMeta } = await import('ky/src/doc/basiclayout.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const body = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
// חיבור חדש בפריסת הדפסה: ביאורים בשני טורים; חיבור קיים (בלי settings.noteCols) – טור אחד, כמו שהיה
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const was = userPrefs.prefs.newDocLayout
userPrefs.prefs.newDocLayout = 'print'
const meta = PL.applyNewDocLayout(newDocMeta('בדיקה'))
if (was == null) delete userPrefs.prefs.newDocLayout
else userPrefs.prefs.newDocLayout = was
const old = newDocMeta('ישן')
old.settings.printLayout = true
const mainOf = m => m.systems.find(s => s.role === 'main')
const defaults = { newDoc: noteColsOf(meta, mainOf(meta)), existing: noteColsOf(old, mainOf(old)) }
const sys = r => meta.systems.find(s => s.role === r)
let k = 0
const note = (s, t) => N.note.create({ id: 'n' + ++k, sys: s.id }, schema.text(t))
const kids = []
for (let i = 0; i < 4; i++)
  kids.push(
    N.paragraph.create({ id: 'b' + i }, [
      schema.text(body),
      note(sys('main'), 'קצר ' + i),
      schema.text(body),
      note(sys('main'), 'עוד ' + i),
      note(sys('foot'), 'הערה ' + i)
    ])
  )
const D = N.doc.create(null, kids)
const o = { defaults }
// הבחירה ברשימה: plPaginate = 'basic', והפריסה של החיבור (תבנית משנה ברורה) נשארת
app.ui.writeLayout('pages')
F.addTab(F.makeTab(D, meta))
await w(500)
const before = JSON.stringify(app.meta.layout)
app.ui.setTemplate(PL.BASIC_TPL)
await w(300)
o.choice = {
  paginate: app.meta.settings.plPaginate,
  basic: PL.plBasic(),
  printPages: PL.plPrintPages(),
  layoutKept: JSON.stringify(app.meta.layout) === before
}
app.ui.setTemplate(PL.PRINT_TPL)
await w(300)
o.back = { paginate: app.meta.settings.plPaginate ?? null, printPages: PL.plPrintPages() }
// הפריסה שנבנית: מדור לכל מערכת, בלי "ברצף" של מדורי התבנית
meta.settings.plPaginate = 'basic'
const secs = () => basicMeta(meta).layout.sections.map(s => [s.title, s.position, s.columns, s.runIn].join(':'))
o.sections = secs()
sys('main').pwRunIn = true
sys('main').pwCols = 2
o.withSys = secs().slice(0, 1)
// העימוד עצמו: הביאורים של המערכת ברצף
const m = document.createElement('div')
m.style.cssText = 'position:absolute;left:-30000px;top:0'
const out = document.createElement('div')
out.style.cssText = 'position:absolute;left:-60000px;top:0'
document.body.append(m, out)
const look = async () => {
  out.replaceChildren()
  const r = await layoutDocument(D, meta, m, out)
  const pg = r.pages[0]
  const notes = [...pg.querySelectorAll('.flow-note')]
  // אזור לכל מדור: המפריד ושם המערכת, ואחריו הביאורים שלה בטורים
  const areas = [...pg.querySelectorAll('.flow-notesbox > .flow-shead')].map(h => {
    const band = h.nextElementSibling
    return h.textContent + ':' + (band?.classList.contains('flow-ncols') ? band.children.length : 1)
  })
  return {
    pages: r.pages.length,
    notes: notes.length,
    runin: pg.querySelectorAll('.flow-piece.runin').length,
    areas
  }
}
delete sys('main').pwCols
o.runIn = await look()
delete sys('main').pwRunIn
o.plain = await look()
// טור אחד שנבחר במפורש
sys('main').pwCols = 1
o.oneCol = (await look()).areas
delete sys('main').pwCols
// כותרת בגוף בשני טורים – בטור, כמו בפריסת ההדפסה (בעימוד הרגיל – לרוחב הטורים)
meta.layout.body.columns = 2
const H = N.doc.create(null, [N.heading.create({ id: 'h1', level: 1 }, schema.text('כותרת')), ...kids])
const head = async () => {
  out.replaceChildren()
  const r = await layoutDocument(H, meta, m, out)
  return r.pages[0].querySelectorAll('.flow-span').length
}
o.headSpan = { basic: await head() }
meta.settings.plPaginate = 'template'
meta.layout.template = 'regular'
o.headSpan.regular = await head()
m.remove()
out.remove()
return o
