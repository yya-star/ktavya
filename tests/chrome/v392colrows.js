// רשת השורות בטורים: גם יישור התחתית נעשה בשורות שלמות, ולכן אף שורה לא זזה ביחס לטור שמולה (stretch)
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const div = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = div('position:absolute;left:-30000px;top:0'),
  out = div('position:absolute;left:0;top:0')
let seed = 9,
  ids = 0
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים וכן'.split(' ')
const words = n => Array.from({ length: n }, () => voc[(rnd() * voc.length) | 0]).join(' ')
const id = () => 'g' + ++ids
const para = (n, attrs) =>
  S.nodes.paragraph.create({ id: id(), ...attrs }, [
    S.text(words(n) + ' '),
    ...(rnd() < 0.5 ? [S.nodes.note.create({ id: id(), sys: 's1' }, S.text(words(12)))] : [])
  ])
const doc = S.nodes.doc.create(
  null,
  Array.from({ length: 90 }, (_, i) =>
    i % 13 === 5
      ? S.nodes.heading.create({ id: id(), level: 3 }, S.text(words(3)))
      : para(10 + ((rnd() * 90) | 0), i % 3 ? null : { indent2: true })
  )
)
const edited = S.nodes.doc.create(
  null,
  doc.children.map((n, i) => (i === 1 ? S.nodes.paragraph.create({ id: id() }, S.text(words(70))) : n))
)
const metaOf = (tpl, cols) => {
  const m = newDocMeta('בדיקה')
  m.layout = templateLayout(tpl, m.systems)
  m.settings.printLayout = false
  m.layout.body.columns = cols
  m.layout.body.alignCols = true
  return m
}
const run = async (d, meta, reuse = {}) => (await layoutDocument(d, meta, measure, out, { reuse })).pages
const html = pages => pages.map(p => p.querySelector('.flow-frame').innerHTML).join('|')
const text = pages =>
  pages.flatMap(p => [...p.querySelectorAll('.ln')].map(l => l.textContent.replace(/\s/g, ''))).join('').length
// שורה שזזה: ליד שורה בטור הראשון, אבל לא בגובה שלה. שורה שמול רווח בין פסקאות אינה כזו
const look = pages => {
  let moved = 0,
    runs = 0,
    short = 0,
    wide = 0
  for (const page of pages)
    for (const run of page.querySelectorAll('.flow-bodybox .ln-cols')) {
      const cols = [...run.children].map(c => [...c.querySelectorAll('.ln')].map(l => l.getBoundingClientRect())),
        [a, ...rest] = cols.filter(c => c.length)
      if (!rest.length) continue
      runs++
      const ends = [a, ...rest].map(c => c.at(-1).top)
      if (Math.max(...ends) - Math.min(...ends) > 1.5) short++
      if (Math.max(...ends) - Math.min(...ends) > a[0].height * 1.6) wide++
      for (const r of rest.flat()) {
        const near = Math.min(...a.map(x => Math.abs(x.top - r.top)))
        if (near > 1.5 && near < r.height * 0.55) moved++
      }
    }
  return { moved, runs, short, wide }
}
const was = { grid: app.prefs.colGrid, engine: app.prefs.layoutEngine }
app.prefs.layoutEngine = 'lines'
const o = {}
for (const [tpl, cols, gap] of [
  ['regular', 2, 0],
  ['regular', 2, 6],
  ['regular', 3, 2],
  ['mb', 2, 2]
]) {
  const meta = metaOf(tpl, cols)
  for (const st of Object.values(meta.styles.para)) st.spaceAfter = gap
  app.prefs.colGrid = 'off'
  const plain = text(await run(doc, meta))
  app.prefs.colGrid = 'on'
  const reuse = {},
    pages = await run(doc, meta, reuse),
    now = look(pages),
    same = text(pages) === plain,
    part = html(await run(edited, meta, reuse)),
    full = html(await run(edited, meta))
  // רוב הרצפים נגמרים באותו קו, ומה שנשאר – שורה אחת לכל היותר
  o[tpl + cols + '-' + gap] = { moved: now.moved, most: now.short < now.runs * 0.4, text: same, partial: part === full }
  if (now.short >= now.runs * 0.4) o[tpl + cols + '-' + gap].seen = now
}
// החשבון לבדו: שורה חסרה נכנסת לפני פסקה, ולא בין כותרת לטקסט שלה
{
  const { stretch } = await import('ky/src/layout/lines/columns.js')
  const line = (l, before = 0, tied = false) => ({ l, before, tied, h: 20, base: 15, enter: 0, leave: 0 }),
    first = [line(0), line(1), line(2), line(3), line(4)],
    add = second => stretch([...first, ...second], [5, 5 + second.length], 20).map(x => (x.rows ? [...x.rows] : []))
  o.rows = [
    add([line(0), line(1), line(0), line(1)]),
    add([line(0), line(0, 20), line(1)]),
    add([line(0), line(0, 20, true), line(1)]),
    add([line(0), line(0), line(0)])
  ]
}
Object.assign(app.prefs, { colGrid: was.grid, layoutEngine: was.engine })
measure.remove()
out.remove()
return o
