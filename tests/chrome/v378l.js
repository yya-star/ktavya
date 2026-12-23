// מנוע השורות: עמודים מלאים (bookFill). בלי רווח ריק בין הגוף לביאורים, בלי חריגה, כל הטקסט בעמודים, עם כל סוגי התוכן;
// עימוד חוזר זהה לעימוד מאפס, וכשהמתג או "מילוי עמודים" כבויים – כמו קודם
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, switchTemplate } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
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
const T = n => S.text(Array.from({ length: n }, () => voc[(rnd() * voc.length) | 0]).join(' ') + ' ')
const id = () => 'l' + ++ids,
  { nodes: N } = S
const para = (attrs = {}, dens = 0.5) => {
  const c = []
  for (let j = 1 + ((rnd() * 5) | 0); j > 0; j--) {
    c.push(T(10 + ((rnd() * 45) | 0)))
    const r = rnd()
    if (r < dens)
      c.push(
        N.note.create({ id: id(), sys: r < 0.3 ? 's1' : r < 0.45 ? 's2' : 's4' }, T(20 + ((rnd() ** 2 * 200) | 0)))
      )
  }
  return N.paragraph.create({ id: id(), ...attrs }, c)
}
const plain = () => N.paragraph.create({ id: id() }, T(12))
const list = () =>
  N.ordered_list.create(
    { id: id() },
    [1, 2, 3].map(() => N.list_item.create(null, [plain()]))
  )
const table = () =>
  N.table.create(
    { id: id() },
    [1, 2, 3].map(() =>
      N.table_row.create(null, [N.table_cell.create(null, [plain()]), N.table_cell.create(null, [plain()])])
    )
  )
const make = (count, rich, dens) => {
  const kids = []
  for (let i = 0; i < count; i++) {
    if (i % 9 === 0) kids.push(N.heading.create({ id: id(), level: i ? 2 : 1 }, S.text('סימן')))
    kids.push(para(rich && i % 7 === 4 ? { dropcap: true } : {}, dens))
    if (rich && i % 6 === 3) kids.push(list())
    if (rich && i % 8 === 5) kids.push(table())
  }
  return N.doc.create(null, kids)
}
const metaOf = (template, change) => {
  const meta = newDocMeta('ב')
  switchTemplate(meta, template)
  change?.(meta)
  return meta
}
const run = (mode, doc, meta, reuse) => {
  Object.assign(app.prefs, { layoutEngine: 'lines', bookFill: mode })
  return layoutDocument(doc, meta, measure, out, { reuse })
}
const ink = (e, side) => {
  let at = side === 'top' ? Infinity : 0
  const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT),
    r = document.createRange()
  while (walk.nextNode()) {
    r.selectNodeContents(walk.currentNode)
    for (const b of r.getClientRects())
      if (b.width > 1) at = side === 'top' ? Math.min(at, b.top) : Math.max(at, b.bottom)
  }
  return at
}
const look = ({ pages, engine, issues }) => {
  const gaps = []
  let bad = issues.length
  pages.forEach((p, i) => {
    const body = p.querySelector('.flow-bodybox'),
      notes = p.querySelector('.flow-notesbox'),
      end = p.querySelector('.flow-frame').getBoundingClientRect().bottom
    const low = ink(body, 'bottom')
    if (Math.max(low, notes ? ink(notes, 'bottom') : 0) > end + 2) bad++
    if (!notes || !body.children.length) return
    const gap = ink(notes, 'top') - low
    // אות פותחת בולטת מעט מתחת לשורה
    if (gap < 1) bad++
    if (i < pages.length - 1) gaps.push(gap)
  })
  gaps.sort((a, b) => b - a)
  return {
    engine,
    bad,
    wide: gaps.filter(g => g > 45).length,
    sum: gaps.reduce((a, b) => a + b, 0),
    pages: pages.length
  }
}
const words = r => r.pages.map(p => p.querySelector('.flow-frame').textContent.replace(/\s+/g, '')).join('').length
const o = {}
const cases = {
  mb: [make(36), metaOf('mb')],
  mbWide: [make(30), metaOf('mb', m => (m.layout.body.expand = false))],
  regular: [make(36), metaOf('regular')],
  columns: [make(36, false, 0.25), metaOf('regular', m => (m.layout.body.columns = 2))],
  rich: [make(36, true), metaOf('mb')]
}
for (const [name, [doc, meta]] of Object.entries(cases)) {
  const before = await run('off', doc, meta),
    was = look(before),
    size = words(before)
  const after = await run('on', doc, meta),
    now = look(after)
  o[name] = {
    engine: now.engine,
    bad: [was.bad, now.bad],
    less: now.sum < was.sum * 0.8,
    // rich: עמוד אחד שבשורה הבאה שלו שני ציונים, ואין מקום להתחיל את שני הביאורים
    wide: now.wide,
    notLonger: now.pages <= was.pages,
    allText: Math.abs(words(after) - size) < size * 0.01
  }
}
// עימוד חוזר אחרי עריכה
const [doc, meta] = cases.mb,
  reuse = {},
  frames = r => r.pages.map(p => p.querySelector('.flow-frame').innerHTML)
await run('on', doc, meta, reuse)
let now = doc,
  differ = 0
for (const at of [3, 20, 34]) {
  const kids = [...now.children]
  kids[at] = para()
  now = doc.copy(N.doc.create(null, kids).content)
  const again = frames(await run('on', now, meta, reuse)),
    fresh = frames(await run('on', now, meta))
  if (again.length !== fresh.length || again.some((x, i) => x !== fresh[i])) differ++
}
o.differ = differ
// "מילוי עמודים" כבוי בחיבור: המתג לא משנה דבר
const noFill = metaOf('mb', m => (m.layout.fillPage = false))
o.docOff = frames(await run('on', doc, noFill)).join() === frames(await run('off', doc, noFill)).join()
app.prefs.layoutEngine = 'book'
app.prefs.bookFill = 'off'
measure.remove()
out.remove()
return o
