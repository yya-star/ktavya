// מנוע השורות בזמן הכתיבה: עימוד חוזר אחרי עריכה זהה לעימוד מאפס, ובחלונית מצוירים רק עמודים שליד המסך
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { targetPages } = await import('ky/src/layout/refpages.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const host = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:-30000px;top:0')
const { doc: Doc, paragraph: P, heading: H, note: N } = S.nodes
let seed = 5,
  ids = 0
const rnd = n => (seed = (seed * 16807) % 2147483647) % n
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const T = n => S.text(Array.from({ length: n }, () => voc[rnd(voc.length)]).join(' ') + ' ')
const id = () => 'q' + ++ids
const note = (sys, n) => N.create({ id: id(), sys }, T(n))
const para = (attrs = {}) =>
  P.create({ id: id(), ...attrs }, [T(20 + rnd(30)), note('s1', 8 + rnd(40)), T(9), note('s2', 5), T(12)])
const list = () =>
  S.nodes.ordered_list.create(
    { id: id() },
    [1, 2, 3].map(() => S.nodes.list_item.create(null, [para()]))
  )
const cell = () => S.nodes.table_cell.create(null, [P.create({ id: id() }, T(6))])
const table = () =>
  S.nodes.table.create(
    { id: id() },
    [1, 2, 3, 4].map(() => S.nodes.table_row.create(null, [cell(), cell()]))
  )
const head = level => H.create({ id: id(), level }, T(2))
const make = n => {
  const kids = []
  for (let i = 0; i < n; i++) {
    if (i % 6 === 0) kids.push(head(i % 12 ? 2 : 1))
    kids.push(i % 9 === 4 ? para({ dropcap: true }) : i % 9 === 7 ? para({ indent2: true }) : para())
    if (i % 7 === 3) kids.push(list())
    if (i % 11 === 5) kids.push(table())
  }
  const last = kids.findLast(k => k.type.name === 'heading')
  const ref = P.create({ id: id() }, [T(5), S.nodes.xref.create({ to: last.attrs.id, show: 'page' }), T(20)])
  return [S.nodes.toc.create({ id: id() }), ref, ...kids]
}
const add = (k, i, ...nodes) =>
  k[i].type === P && (k[i] = k[i].copy(k[i].content.append(P.create(null, nodes).content)))
const edits = [
  (k, i) => add(k, i, T(1)),
  (k, i) => add(k, i, T(30)),
  (k, i) => k.splice(i, 1),
  (k, i) => k.splice(i, 0, para(), para()),
  (k, i) => add(k, i, note('s2', 9)),
  (k, i) => k.splice(i, 0, head(1)),
  (k, i) => k.splice(i, 0, S.nodes.page_break.create()),
  (k, i) => k[i].type === P && k.splice(i, 1, k[i].copy(k[i].content.cut(0, 30)))
]
const plain = p => p.outerHTML.replace(/line-\d+/g, 'line')
const engine = app.prefs.layoutEngine
app.prefs.layoutEngine = 'lines'
const o = {}
const place = (meta, sys, position) => (meta.layout.sections.find(s => s.systems.includes(sys)).position = position)
const metas = {
  regular: newDocMeta('ד'),
  columns: newDocMeta('ד'),
  mb: newDocMeta('ד'),
  side: newDocMeta('ד')
}
for (const [k, m] of Object.entries(metas)) m.layout = templateLayout(k === 'mb' ? 'mb' : 'regular', m.systems)
metas.columns.layout.body.columns = 2
place(metas.side, 's2', 'margin')
for (const [name, meta] of Object.entries(metas)) {
  const kids = make(16),
    reuse = {},
    lay = (doc, opts) => layoutDocument(doc, meta, measure, out, opts)
  await lay(Doc.create(null, kids), { reuse })
  const r = (o[name] = { bad: [], refs: 0, met: 0 })
  for (let t = 0; t < 12; t++) {
    edits[t % edits.length](kids, 2 + rnd(kids.length - 2))
    const doc = Doc.create(null, kids.slice()),
      again = await lay(doc, { reuse, lazy: i => i % 2 === 0 })
    again.pages.forEach((_, i) => again.draw(i))
    const got = again.pages.map(plain),
      full = await lay(doc, {}),
      want = full.pages.map(plain)
    if (got.length !== want.length || got.some((x, i) => x !== want[i])) r.bad.push(t)
    // המיקום לפי החלוקה, מול מה שמצויר
    for (const [key, page] of targetPages(full.pages)) if (full.pageOf(key) !== page) r.refs++
    if (again.timing.converged != null) r.met++
  }
  r.met = r.met > 0
}

// החלונית
Object.assign(app.prefs, { paneRefresh: 'change', pageFit: true })
F.addTab(F.makeTab(Doc.create(null, make(90)), metas.regular))
app.ui.setView('split')
const pv = app.pv,
  pages = () => [...pv.wrap.querySelectorAll('.page')],
  drawn = p => !!p.querySelector('.ln')
const settle = async () => {
  await wait(400)
  while (pv.state.running) await wait(20)
}
await settle()
o.engine = pv.state.result.engine
o.all = pages().length === pv.state.result.pages.length
o.some = pages().filter(drawn).length < pages().length / 2
const before = pages(),
  type = async () => {
    let at = 0
    app.view.state.doc.forEach((b, pos, i) => i === 3 && (at = pos + 5))
    app.view.dispatch(app.view.state.tr.insertText('א', at))
    await settle()
  }
await type()
await type()
const now = pages()
o.stay = now.filter((p, i) => p === before[i]).length > now.length / 2
o.tags = now.every(p => p.querySelectorAll('.page-num-tag').length === 1)
pv.gotoPage(now.length - 2)
await wait(200)
o.jump = drawn(now[now.length - 2])
const paper = host('position:absolute;left:-30000px;top:0')
await type() // שוב עמודים שלא צוירו
await pv.print({ into: paper })
const printed = [...paper.querySelectorAll('.page')]
o.print = printed.length === now.length && printed.every(p => drawn(p) || p.classList.contains('blank-page'))
paper.remove()
o.full = pages().every(p => drawn(p) || p.classList.contains('blank-page'))
// מעבר למנוע הקודם וחזרה
app.prefs.layoutEngine = 'book'
await pv.run(true)
o.back = pv.state.result.engine || 'previous'
app.prefs.layoutEngine = 'lines'
await pv.run()
o.again = pv.state.result.engine
app.prefs.layoutEngine = engine
measure.remove()
out.remove()
return o
