// הפניות בעמודי הספר: תוכן עניינים, רשימת איורים, מפתח, הפניה לעמוד, כיתובים, ציטוט ורשימת מקורות – אותו תוכן ואותם
// מספרים במנוע השורות, במנוע הקודם ובמנוע הישן, והמספר הוא העמוד שבו היעד באמת נמצא; וגם בהדפסה של דפי הכתיבה
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { settleFields } = await import('ky/src/doc/autofields.js')
const { standardPrint } = await import('ky/src/ui/pages/standardprint.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { EditorState } = await import('prosemirror-state')
const { newId } = await import('ky/src/util.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const N = S.nodes,
  o = {}
const T = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const P = (...c) =>
  N.paragraph.create(
    { id: newId() },
    c.map(x => (typeof x === 'string' ? S.text(x) : x))
  )
const H = (t, level, id) => N.heading.create({ id, level }, S.text(t))
const X = (term, a = {}) => N.index_entry.create({ term, ...a })
const cv = document.createElement('canvas')
cv.width = 60
cv.height = 20
const img = (id, above) =>
  N.image.create({
    id,
    src: cv.toDataURL(),
    natW: 60,
    natH: 20,
    width: 30,
    caption: 'איור : ציור',
    cap: { label: 'איור', fmt: 'num', chap: false, n: '', above }
  })
const cell = t => N.table_cell.create(null, P(t))
const body = () => [
  N.toc.create({
    id: 't1',
    depth: 3,
    leader: 'line',
    frame: false,
    levels: [{ bold: true, size: 110 }, { indent: 3 }]
  }),
  N.toc.create({ id: 't2', of: 'איור', title: 'איורים', inline: true }),
  H('ראשון', 1, 'h1'),
  P(
    'עיינו ',
    N.xref.create({ to: 'cap', show: 'num' }),
    ', ',
    N.xref.create({ to: 'h3', show: 'page', word: true, rel: true }),
    ' ',
    N.cite.create({ src: 'b', page: '4' }),
    X('שבת')
  ),
  img('p1', false),
  P(X('שבת'), T.repeat(20)),
  H('שני', 2, 'h2'),
  P(X('שבת'), T.repeat(45)),
  N.paragraph.create({ id: 'cap', align: 'center', keepNext: true }, [
    S.text('טבלה '),
    N.seq.create({ label: 'טבלה' }),
    S.text(': סדר')
  ]),
  N.table.create(null, N.table_row.create(null, [cell('א'), cell('ב')])),
  P(X('שבת', { bold: true }), X('ברכות', { sub: 'סדר' }), T.repeat(30)),
  img('p2', true),
  N.paragraph.create({ id: 'h3', outline: 3 }, S.text('פסקה בתוכן')),
  P(T.repeat(12)),
  N.index_block.create({ id: 'ix', ranges: true, letters: true, cols: 2 }),
  N.bib_block.create({ id: 'bib' })
]
const result = () => app.pv.state.result
const open = async (engine, classic = false) => {
  app.prefs.layoutEngine = engine
  const meta = PL.applyNewDocLayout(M.newDocMeta('ספר'))
  meta.styles.heading[1].num = 'perek'
  meta.settings.sources = [{ id: 'b', author: 'כהן', title: 'הלכות', year: 'תש״ס' }]
  if (classic) {
    meta.settings.printLayout = false
    meta.layout.body.engine = 'classic'
  }
  const doc = settleFields(EditorState.create({ doc: N.doc.create(null, body()) }).tr, meta).doc
  F.addTab(F.makeTab(doc, meta))
  app.ui.setView('split')
  await w(300)
  await app.pv.run(true)
  for (let i = 0; i < 60 && (app.pv.state.running || !result()); i++) await w(100)
  await w(400)
}
const seen = (page, el) => {
  const a = page.getBoundingClientRect(),
    b = el.getBoundingClientRect()
  return b.height > 0 && b.top >= a.top - 1 && b.bottom <= a.bottom + 1 && !el.closest('[style*="visibility: hidden"]')
}
const read = pages => {
  const all = sel => pages.flatMap(p => [...p.querySelectorAll(sel)].filter(e => seen(p, e)))
  const text = sel => all(sel).map(e => e.textContent)
  return {
    toc: text('.toc-title,.toc-row'),
    index: text('.ix-letter,.ix-term,.ix-sub'),
    xref: text('.xref'),
    captions: text('figcaption').concat(all('.capno').map(e => e.textContent)),
    cite: text('.cite'),
    bib: text('.bib-title,.bib-row'),
    look: all('.toc-row')
      .slice(0, 2)
      .map(e => [
        getComputedStyle(e).fontWeight,
        e.querySelector('.toc-dots') && getComputedStyle(e.querySelector('.toc-dots')).borderBottomStyle
      ]),
    above: all('figure').map(f => f.firstElementChild.tagName)
  }
}
// בכל שורה של התוכן – המספר הוא של העמוד שבו היעד נמצא
const right = pages => {
  const label = p => p.querySelector('.pnum')?.textContent.replace(/[^א-ת0-9]/g, '')
  const at = id =>
    pages.find(p =>
      [...p.querySelectorAll(`[data-bid="${id}"]`)].some(e => seen(p, e) || e.getBoundingClientRect().height)
    )
  return pages
    .flatMap(p => [...p.querySelectorAll('.toc-row')])
    .every(r => {
      const page = at(r.dataset.target)
      return page && label(page) === r.querySelector('.tocp').textContent
    })
}
for (const [name, engine, classic] of [
  ['lines', 'lines'],
  ['book', 'book'],
  ['classic', 'lines', true]
]) {
  await open(engine, classic)
  const els = result().els
  o[name] = {
    engine: result().engine || (result().M ? 'classic' : 'book'),
    pages: els.length,
    ...read(els),
    ...(classic ? {} : { right: right(els) })
  }
}
app.prefs.layoutEngine = 'lines'
// הדפסה של דפי הכתיבה
await open('lines')
app.ui.setView('write')
app.ui.writeLayout('pages')
await w(900)
const box = document.createElement('div')
document.body.append(box)
await standardPrint({ into: box })
const text = sel => [...box.querySelectorAll(sel)].map(e => e.textContent)
o.print = {
  toc: text('.toc-title,.toc-row'),
  index: text('.ix-letter,.ix-term,.ix-sub'),
  xref: text('.xref'),
  cite: text('.cite'),
  bib: text('.bib-row'),
  hidden: [...box.querySelectorAll('.toc')].map(t => getComputedStyle(t, '::before').content)
}
box.remove()
return o
