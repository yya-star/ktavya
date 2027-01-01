// קטעים ארוכים מעמוד: בכל סוג פסקה, בשני המנועים. שום דבר לא נחתך, לא חסר ולא מפיל את העימוד. טבלה עם תא ארוך מעמוד –
// נחלקת בין שורות הטקסט, וכל תא ממשיך בטור שלו
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, switchTemplate } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { nodes: S } = schema
const div = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = div('position:absolute;left:-30000px;top:0'),
  out = div('position:absolute;left:0;top:0')
let seed = 11,
  ids = 0
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים בשעת העריכה'.split(' ')
const w = n => Array.from({ length: n }, () => voc[(rnd() * voc.length) | 0]).join(' ')
const id = () => 'g' + ++ids
const T = n => schema.text(w(n) + ' '),
  note = (sys, n) => S.note.create({ id: id(), sys }, T(n)),
  P = (...c) => S.paragraph.create({ id: id() }, c),
  cell = (...c) => S.table_cell.create(null, c),
  row = (...c) => S.table_row.create(null, c),
  item = (...c) => S.list_item.create(null, c)
const around = () => P(T(40), note('s1', 30), T(30), note('s2', 20))
const table = () =>
  S.table.create({ id: id() }, [
    row(
      cell(P(T(400), note('s1', 60), T(500), note('s2', 60), T(300)), P(T(100))),
      cell(P(T(700)), P(T(200), note('s1', 20)))
    ),
    row(cell(P(T(5))), cell(P(T(5))))
  ])
const shapes = {
  paragraph: () => P(T(3000)),
  heading: () => S.heading.create({ id: id(), level: 2 }, T(1000)),
  quote: () => S.blockquote.create({ id: id() }, [P(T(1200)), P(T(500), note('s1', 60), T(100))]),
  item: () => S.ordered_list.create({ id: id() }, [item(P(T(1500))), item(P(T(20)))]),
  list: () =>
    S.ordered_list.create(
      { id: id() },
      Array.from({ length: 40 }, () => item(P(T(30), note('s1', 15), T(10))))
    ),
  note: () => P(T(40), note('s1', 2500), T(40)),
  crowded: () => P(T(8), note('s1', 900), note('s2', 900), note('s4', 900), T(60)),
  many: () => P(T(8), ...Array.from({ length: 12 }, () => note('s1', 250)), T(60)),
  table
}
const bare = s => s.replace(/[\s\u200b]/g, '')
const strip = n => {
  let text = ''
  n.descendants(c => {
    if (c.isText) text += c.text
    return c.type.name !== 'note'
  })
  return bare(text)
}
const noteText = doc => {
  let n = 0
  doc.descendants(c => {
    if (c.type.name === 'note') n += bare(c.textContent).length
  })
  return n
}
let lateIn = []
const look = async (doc, template, engine) => {
  const meta = newDocMeta('ב')
  switchTemplate(meta, template)
  app.prefs.layoutEngine = engine
  let r
  try {
    r = await layoutDocument(doc, meta, measure, out, {})
  } catch (e) {
    return e.message
  }
  const problems = []
  if (r.fallback) problems.push('fallback')
  const late = r.issues.filter(i => i.kind === 'late')
  if (r.issues.length > late.length) problems.push('issues')
  // הודעה על ביאור שמתחיל אחרי העמוד של הציון שלו: בדיוק בעמודים שבהם מצויר ציון כזה
  if (engine === 'lines') {
    const drawn = r.pages.flatMap((p, i) =>
      [...p.querySelectorAll('.flow-bodybox .nmark[data-nid]')].some(m => r.pageOf(m.dataset.nid) > i) ? [i] : []
    )
    if (drawn.join() !== late.map(i => i.page).join()) problems.push('late ' + drawn)
    if (late.length) lateIn.push(template)
  }
  const text = bare(
      r.pages
        .flatMap(p => [...p.querySelectorAll('.flow-frame')])
        .map(e => {
          const c = e.cloneNode(true)
          c.querySelectorAll('.nmark,.sl,.flow-titles').forEach(x => x.remove())
          return c.textContent
        })
        .join('')
    ).length,
    want = doc.children.reduce((a, n) => a + strip(n).length, 0) + noteText(doc)
  if (Math.abs(text - want) > want * 0.002) problems.push('text ' + (text - want))
  for (const p of r.pages) {
    const f = p.querySelector('.flow-frame').getBoundingClientRect(),
      b = p.querySelector('.flow-bodybox'),
      n = p.querySelector('.flow-notesbox'),
      last = b?.lastElementChild?.getBoundingClientRect().bottom || 0,
      end = n?.children.length ? n.getBoundingClientRect().top : f.bottom
    // המרווח שאחרי הפסקה האחרונה יכול להישאר מחוץ לעמוד
    if (engine === 'lines' && last > end + 4) problems.push('over ' + p.dataset.page + ' ' + Math.round(last - end))
  }
  return problems.join() || 'ok'
}
const o = {}
for (const [name, make] of Object.entries(shapes)) {
  seed = 11
  lateIn = []
  const doc = S.doc.create(null, [around(), make(), around(), around()])
  o[name] = { mb: await look(doc, 'mb', 'lines'), regular: await look(doc, 'regular', 'lines') }
  if (lateIn.length) o[name].late = lateIn
  if (['quote', 'item', 'list'].includes(name))
    for (const t of ['mb', 'sa', 'gemara']) o[name]['book ' + t] = await look(doc, t, 'book')
}
// התוכן של כל תא נשאר בטור שלו ובסדר
const doc = S.doc.create(null, [around(), table()])
app.prefs.layoutEngine = 'lines'
const r = await layoutDocument(doc, newDocMeta('ב'), measure, out, {})
o.cells = [0, 1].map(i => {
  const got = r.pages
    .flatMap(p => [...p.querySelectorAll('.flow-bodybox tr')])
    .map(t => {
      const c = t.children[i].cloneNode(true)
      c.querySelectorAll('.nmark').forEach(x => x.remove())
      return c.textContent
    })
  return bare(got.join('')) === strip(doc.child(1).child(0).child(i)) + strip(doc.child(1).child(1).child(i))
})
app.prefs.layoutEngine = 'book'
measure.remove()
out.remove()
return o
