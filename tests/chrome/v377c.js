// מנוע השורות – גוף בטורים: חיתוך מחושב, טורים שנגמרים באותו קו, ומספר טורים שמשתנה באמצע החיבור
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { SECTION_ATTRS } = await import('ky/src/doc/sections.js')
const { balance, split, stretch, leftover } = await import('ky/src/layout/lines/columns.js')
const { newId } = await import('ky/src/util.js')
const o = {}

// ---- החשבון ----
const line = (l, more) => ({
  b: 0,
  l,
  h: 20,
  base: 15,
  before: 0,
  enter: 0,
  leave: 0,
  open: true,
  forced: false,
  ...more
})
const list = (n, more = {}) => Array.from({ length: n }, (_, l) => line(l, more[l]))
const cut = (units, cols) => {
  const h = balance(units, units.length, cols, units[0].h, 1000)
  return [h, split(units, units.length, cols, h)].join('|')
}
o.seven = cut(list(7), 3)
o.heading = cut(list(6, { 3: { open: false } }), 2)
o.forced = cut(list(8, { 2: { forced: true } }), 2)
o.tooMany = balance(list(6, { 2: { forced: true }, 4: { forced: true } }), 6, 2, 20, 1000)
const spaced = list(8, { 2: { l: 0, before: 4 } })
o.stretch = stretch(spaced, [4, 8]).map(x => [x.para, x.line].map(v => Math.round(v * 100)).join())
o.leftover = leftover(list(7), [4, 7])

// ---- עמודים ----
const host = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:0;top:0;z-index:99999;background:#888')
let seed = 5
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים (73) בְּרֵאשִׁ֖ית Word וכן'.split(' ')
const words = n => Array.from({ length: n }, () => voc[(rnd() * voc.length) | 0]).join(' ')
const para = (attrs, n = 60) =>
  S.nodes.paragraph.create({ id: newId(), ...attrs }, [
    S.text(words(n / 2)),
    S.nodes.note.create({ id: newId('n'), sys: 's1' }, S.text(words(14))),
    S.text(' ' + words(n / 2))
  ])
const head = () => S.nodes.heading.create({ id: newId(), level: 2 }, S.text('פרק ' + words(1)))
const text = n =>
  Array.from({ length: n }, (_, i) => (i % 7 === 3 ? head() : para({ keepTogether: i % 9 === 5 || null })))
const section = a => S.nodes.section_break.create({ ...SECTION_ATTRS, id: newId(), ...a })
const docOf = kids => S.nodes.doc.create(null, kids)
const metaOf = columns => {
  const m = newDocMeta('בדיקה')
  m.settings.printLayout = true
  m.settings.plPaginate = 'basic'
  m.layout.body.columns = columns
  return m
}
const run = (engine, d, m) => {
  app.prefs.layoutEngine = engine
  return layoutDocument(d, m, measure, out, {})
}
const chars = pages =>
  pages
    .flatMap(p => [...p.querySelectorAll('.flow-piece')])
    .reduce((a, e) => a + e.textContent.replace(/\s/g, '').length, 0)
const baseOf = col => {
  const last = [...col.querySelectorAll('.ln')].at(-1),
    m = document.createElement('span')
  m.style.cssText = 'display:inline-block;width:0;height:0'
  last.append(m)
  const y = m.getBoundingClientRect().bottom
  m.remove()
  return y
}

const doc = docOf(text(70)),
  meta = metaOf(2)
const a = await run('book', doc, meta),
  ca = chars(a.pages)
const b = await run('lines', doc, meta)
o.engine = b.engine === 'lines' && !b.fallback
o.sameText = chars(b.pages) === ca
o.pagesClose = Math.abs(a.pages.length - b.pages.length) <= 1
const rows = b.pages.slice(0, -1).map(p => p.querySelector('.ln-cols'))
o.even = rows.filter(r => Math.abs(baseOf(r.children[0]) - baseOf(r.children[1])) < 1).length / rows.length > 0.8
o.headNotLast = !out.querySelector('.ln-col > .flow-piece:last-child h2')
// אחרי כותרת נשארות באותו טור לפחות שתי שורות (או פסקה שלמה)
o.linesAfterHead = [...out.querySelectorAll('.ln-col .flow-piece:has(h2)')].every(
  h => !h.nextElementSibling || h.nextElementSibling.querySelectorAll('.ln').length > 1
)
o.inPage = b.pages.every(p => {
  const n = p.querySelector('.flow-notesbox')?.getBoundingClientRect(),
    f = p.querySelector('.flow-frame').getBoundingClientRect(),
    low = Math.max(...[...p.querySelectorAll('.ln-col .ln')].map(l => l.getBoundingClientRect().bottom))
  return low <= (n?.top ?? f.bottom) + 1 && (!n || Math.abs(n.bottom - f.bottom) < 1)
})
o.keepOnPage =
  b.pages.length > 1 &&
  doc.content.content
    .filter(n => n.attrs.keepTogether)
    .every(n => {
      const ps = [...out.querySelectorAll('.ln-cols [data-flow-id="' + n.attrs.id + '"]')]
      return new Set(ps.map(x => x.closest('.page'))).size === 1
    })

// מקטע רציף: טור אחד, שלושה עם קו, שניים – באותו עמוד; כותרת בסגנון של טור אחד עוברת לרוחב
const mixed = docOf([
  para({}, 40),
  section({ start: 'continuous', cols: 3, colRule: true }),
  para({}, 60),
  para({}, 60),
  section({ start: 'continuous', cols: 2 }),
  para({}, 60),
  section({ start: 'odd', cols: 2 }),
  para({}, 60),
  S.nodes.column_break.create({ id: newId() }),
  para({}, 30)
])
const c = await run('lines', mixed, metaOf(1))
o.runs = c.pages.map(p =>
  [...p.querySelectorAll('.ln-cols')].map(r => r.dataset.cols + (r.classList.contains('ruled') ? '|' : '')).join()
)
o.blank = c.pages.map(p => p.classList.contains('blank-page'))
o.sectFirst = c.pages.map(p => p.dataset.sectFirst === '1')
const broken = c.pages.at(-1).querySelector('.ln-cols')
o.columnBreak = [...broken.children].map(x => x.children.length).join()
o.rtl = broken.children[0].getBoundingClientRect().left > broken.children[1].getBoundingClientRect().right
const wide = await run('lines', docOf([para({}), section({ start: 'page', top: 40 }), para({})]), metaOf(1))
o.margins = wide.engine === 'lines' && wide.els.map(p => parseFloat(p.querySelector('.flow-frame').style.top) > 100).join()
app.prefs.layoutEngine = 'book'
measure.remove()
out.remove()
return o
