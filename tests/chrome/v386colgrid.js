// השורות בטורי הגוף זו מול זו (colGrid): עם המתג פחות שורות לא מיושרות, הטורים נגמרים יחד, הטקסט אותו דבר, ועימוד
// חלקי אחרי עריכה נותן אותם עמודים כמו עימוד מלא. בלי טורים – אין שינוי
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
const para = n =>
  S.nodes.paragraph.create({ id: id() }, [
    S.text(words(n) + ' '),
    ...(rnd() < 0.5 ? [S.nodes.note.create({ id: id(), sys: 's1' }, S.text(words(12)))] : [])
  ])
const doc = S.nodes.doc.create(
  null,
  Array.from({ length: 90 }, (_, i) =>
    i % 13 === 5 ? S.nodes.heading.create({ id: id(), level: 3 }, S.text(words(3))) : para(10 + ((rnd() * 90) | 0))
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
const run = async (grid, d, meta, reuse = {}) => {
  app.prefs.colGrid = grid
  const { pages } = await layoutDocument(d, meta, measure, out, { reuse })
  return pages
}
const html = pages => pages.map(p => p.querySelector('.flow-frame').innerHTML).join('|')
const text = pages =>
  pages.flatMap(p => [...p.querySelectorAll('.ln')].map(l => l.textContent.replace(/\s/g, ''))).join('')
const baseline = line => {
  const mark = document.createElement('span')
  mark.style.cssText = 'display:inline-block;width:0;height:0'
  line.append(mark)
  const y = mark.getBoundingClientRect().bottom
  mark.remove()
  return y
}
const look = pages => {
  let off = 0,
    all = 0,
    over = 0
  for (const page of pages) {
    const bottom = page.querySelector('.flow-frame').getBoundingClientRect().bottom
    if ([...page.querySelectorAll('.flow-piece')].some(e => e.getBoundingClientRect().bottom > bottom + 1.5)) over++
    for (const run of page.querySelectorAll('.ln-cols')) {
      const [a, ...rest] = [...run.children]
        .map(c => [...c.querySelectorAll('.ln')].map(baseline))
        .filter(c => c.length)
      for (const y of rest.flat()) {
        if (y > a.at(-1) + 2) continue
        all++
        if (Math.min(...a.map(x => Math.abs(x - y))) > 1.5) off++
      }
    }
  }
  return { part: off / all, over }
}
const was = app.prefs.colGrid,
  engine = app.prefs.layoutEngine
app.prefs.layoutEngine = 'lines'
const o = {}
for (const [tpl, cols] of [
  ['mb', 2],
  ['regular', 2],
  ['regular', 3]
]) {
  const meta = metaOf(tpl, cols),
    before = await run('off', doc, meta),
    plain = text(before).length,
    old = look(before),
    reuse = {},
    pages = await run('on', doc, meta, reuse),
    now = look(pages),
    same = text(pages).length === plain
  const part = html(await run('on', edited, meta, reuse)),
    full = html(await run('on', edited, meta))
  o[tpl + cols] = { better: now.part < old.part / 2, over: now.over, text: same, partial: part === full }
}
const one = metaOf('mb', 1)
o.oneColumn = html(await run('off', doc, one)) === html(await run('on', doc, one))
Object.assign(app.prefs, { colGrid: was, layoutEngine: engine })
measure.remove()
out.remove()
return o
