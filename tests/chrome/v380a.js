// מרווחים בין הביאורים (noteGaps): מתחת לביאור שנגמר בזוג של משנה ברורה, בשני המנועים, ובין ביאורים שלא ברצף במנוע השורות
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
const id = () => 'f' + ++ids
const make = (count, long = 260) => {
  const kids = []
  for (let i = 0; i < count; i++) {
    if (i % 9 === 0) kids.push(S.nodes.heading.create({ id: id(), level: i ? 2 : 1 }, S.text('סימן')))
    const c = []
    for (let j = 1 + ((rnd() * 5) | 0); j > 0; j--) {
      c.push(T(10 + ((rnd() * 45) | 0)))
      const r = rnd()
      if (r < 0.5)
        c.push(
          S.nodes.note.create(
            { id: id(), sys: r < 0.3 ? 's1' : r < 0.45 ? 's2' : 's4' },
            T(20 + ((rnd() ** 2 * long) | 0))
          )
        )
    }
    kids.push(S.nodes.paragraph.create({ id: id() }, c))
  }
  return S.nodes.doc.create(null, kids)
}
const ink = (e, side) => {
  const r = document.createRange()
  r.selectNodeContents(e)
  const list = [...r.getClientRects()].filter(b => b.width > 1).map(b => b[side])
  return side === 'top' ? Math.min(...list) : Math.max(...list)
}
const doc = make(36),
  o = {}
const run = async (engine, gaps, change, content = doc) => {
  Object.assign(app.prefs, { layoutEngine: engine, bookFill: 'on', bookPair: 'on', noteGaps: gaps })
  const meta = newDocMeta('ב')
  switchTemplate(meta, 'mb')
  change?.(meta)
  out.replaceChildren()
  return layoutDocument(content, meta, measure, out)
}
const look = ({ pages, issues }) => {
  const under = [],
    flow = [],
    between = []
  let over = 0
  for (const p of pages) {
    const frame = p.querySelector('.flow-frame').getBoundingClientRect()
    if ([...p.querySelectorAll('.flow-piece')].some(e => e.getBoundingClientRect().bottom > frame.bottom + 1.5)) over++
    const pair = p.querySelector('.flow-pair'),
      wide = p.querySelector('.flow-wide')
    // ביאורים שלא ברצף, זה מתחת לזה
    for (const lane of p.querySelectorAll('.flow-pair > .flow-lane, .flow-wide > .flow-lane')) {
      const list = [...lane.children].filter(e => e.matches('.flow-piece:not(.runin)'))
      list.slice(1).forEach((e, i) => between.push(ink(e, 'top') - ink(list[i], 'bottom')))
    }
    if (!pair || !wide || ![...pair.children].every(l => l.textContent)) continue
    const ends = [...pair.children].map(l => ink(l, 'bottom')).sort((a, b) => a - b),
      top = ink(wide, 'top')
    under.push(top - ends[0])
    flow.push(top - ends[1])
  }
  const mid = list => list.sort((a, b) => a - b)[list.length >> 1]
  return {
    least: Math.min(...under),
    most: Math.max(...flow),
    between: mid(between),
    over,
    n: under.length,
    issues: issues.length
  }
}
const words = pages =>
  pages.map(p => p.querySelector('.flow-notesbox')?.textContent.replace(/\s+/g, '') || '').join('').length
const near = (a, b) => Math.abs(a - b) < 0.6
for (const engine of ['lines', 'book']) {
  const off = await run(engine, 'off'),
    was = look(off),
    size = words(off.pages)
  const on = await run(engine, 'on'),
    now = look(on)
  const zero = look(await run(engine, 'on', m => (m.layout.body.pairBelow = 0)))
  const six = look(await run(engine, 'on', m => (m.layout.body.pairBelow = 6)))
  o[engine] = {
    pages: now.n > 2 && was.n > 2,
    // לפחות חצי מהמרווח שנקבע (3 מ״מ) נוסף מתחת לביאור שנגמר, והביאור שממשיך – בלי קפיצה
    under: now.least - was.least > 4,
    joined: now.most < 5,
    setting: [near(zero.least, was.least), six.least > now.least],
    inside: [now.over, six.over, now.issues],
    text: Math.abs(words(on.pages) - size) < size * 0.01,
    between: Math.round(now.between - was.between)
  }
}
// ביאור שממשיך לרוחב העמוד יוצא ישירות מהטור שלו, והטור שלו הוא הנמוך; כשאין המשך בעמוד – שני הטורים נגמרים באותו קו
{
  const base = ln => {
      const probe = div('display:inline-block;width:0;height:0')
      ln.append(probe)
      const y = probe.getBoundingClientRect().bottom
      probe.remove()
      return y
    },
    lines = e => [...e.querySelectorAll('.ln')],
    idOf = e => e?.dataset.flowId,
    bad = { join: 0, low: 0, gap: 0, even: 0, over: 0, issues: 0 },
    seen = { wide: 0, even: 0 }
  for (const [count, long, below] of [
    [18, 260, 4.5],
    [12, 1500, 4.5],
    [12, 1500, 6],
    [14, 900, 3]
  ]) {
    const change = m => (m.layout.body.pairBelow = below),
      { pages, issues } = await run('lines', 'on', change, make(count, long))
    bad.issues += issues.length
    for (const p of pages) {
      const frame = p.querySelector('.flow-frame').getBoundingClientRect()
      if ([...p.querySelectorAll('.flow-piece')].some(e => e.getBoundingClientRect().bottom > frame.bottom + 1.5))
        bad.over++
      const lanes = [...(p.querySelector('.flow-pair')?.children || [])].filter(l => lines(l).length),
        wide = p.querySelector('.flow-wide')
      if (lanes.length < 2) continue
      const ends = lanes.map(l => base(lines(l).at(-1)))
      if (wide) {
        const id = idOf(wide.querySelector('[data-flow-id]')),
          k = lanes.findIndex(l => idOf([...l.querySelectorAll('[data-flow-id]')].at(-1)) === id)
        if (k < 0) continue
        seen.wide++
        if (lines(wide)[0].getBoundingClientRect().top - lines(lanes[k]).at(-1).getBoundingClientRect().bottom > 1)
          bad.join++
        if (ends[k] <= ends[1 - k]) bad.low++
        if (ends[k] - ends[1 - k] < ((below * 96) / 25.4) * 0.75) bad.gap++
      } else if (lanes.every(l => lines(l).length > 11) && pages.at(-1) !== p) {
        seen.even++
        if (Math.abs(ends[0] - ends[1]) > 1) bad.even++
      }
    }
  }
  o.ends = { seen: [seen.wide > 4, seen.even > 2], bad }
}
for (const k of ['layoutEngine', 'bookFill', 'bookPair', 'noteGaps']) delete app.prefs[k]
measure.remove()
out.remove()
return o
