// המנוע הקודם: עמודים מלאים (bookFill) והזוג במשנה ברורה (bookPair). כל הביאורים בעמודים, בלי חריגה, ובלי שינוי כשהמתגים כבויים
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
const make = count => {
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
            T(20 + ((rnd() ** 2 * 260) | 0))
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
const metaOf = change => {
  const meta = newDocMeta('ב')
  switchTemplate(meta, 'mb')
  change?.(meta)
  return meta
}
const run = async (mode, meta = metaOf(), d = doc) => {
  app.prefs.bookFill = app.prefs.bookPair = mode
  out.replaceChildren()
  return layoutDocument(d, meta, measure, out)
}
const look = ({ pages }) => {
  const gaps = [],
    touch = [],
    level = []
  let over = 0
  for (const p of pages.slice(0, -1)) {
    const body = p.querySelector('.flow-bodybox'),
      notes = p.querySelector('.flow-notesbox'),
      frame = p.querySelector('.flow-frame').getBoundingClientRect()
    if (notes?.children.length) gaps.push(ink(notes, 'top') - ink(body, 'bottom'))
    if ([...p.querySelectorAll('.flow-piece')].some(e => e.getBoundingClientRect().bottom > frame.bottom + 1.5)) over++
    const pair = p.querySelector('.flow-pair'),
      wide = p.querySelector('.flow-wide')
    if (!pair || !wide || ![...pair.children].every(l => l.textContent)) continue
    const ends = [...pair.children].map(l => ink(l, 'bottom'))
    touch.push(Math.max(...ends.map(b => ink(wide, 'top') - b)))
    level.push(Math.abs(ends[0] - ends[1]))
  }
  return { gap: Math.max(...gaps), touch: Math.max(...touch), level: Math.max(...level), over, wide: touch.length }
}
const words = pages => pages.map(p => p.querySelector('.flow-frame').textContent.replace(/\s+/g, '')).join('').length
const off = await run('off'),
  was = look(off),
  size = words(off.pages)
const on = await run('on'),
  now = look(on)
// לפני השינוי יש בחיבור הזה עמודים עם רווח ריק; עכשיו הרווח הוא רק המרווח הקבוע שמעל הביאורים ועוד שורה לכל היותר
o.before = was.gap > 60
o.filled = now.gap < 40
o.inside = [was.over, now.over]
o.notLonger = on.pages.length <= off.pages.length
o.allText = Math.abs(words(on.pages) - size) < size * 0.01
o.issues = on.issues.length
// השורות הרחבות צמודות לשני הטורים הקצרים, שנגמרים באותו קו
o.wide = now.wide > 0
o.touch = now.touch < 5
o.level = now.level < 3
// המרווח בין שני הביאורים: 5 מ״מ או לפי העימוד
const gapOf = async change => {
  await run('on', metaOf(change))
  const [x, y] = [...out.querySelector('.flow-pair').children].map(l => l.getBoundingClientRect())
  return Math.round(((x.left - y.right) / 96) * 254) / 10
}
o.pairGap = [await gapOf(), await gapOf(m => (m.layout.body.pairGap = 8))]
// "מילוי עמודים" כבוי בחיבור – בלי פיזור
o.docOff =
  look(
    await run(
      'on',
      metaOf(m => (m.layout.fillPage = false))
    )
  ).gap > 40
// ביאורים צמודים לגוף בעמוד קצר
const small = S.nodes.doc.create(null, [
  S.nodes.paragraph.create({ id: id() }, [T(40), S.nodes.note.create({ id: id(), sys: 's1' }, T(30)), T(9)])
])
const shortGap = async place => {
  const { pages } = await run(
    'on',
    metaOf(m => (m.layout.notesShort = place)),
    small
  )
  return ink(pages[0].querySelector('.flow-notesbox'), 'top') - ink(pages[0].querySelector('.flow-bodybox'), 'bottom')
}
o.short = [(await shortGap('page')) > 200, (await shortGap('body')) < 60]
delete app.prefs.bookFill
delete app.prefs.bookPair
measure.remove()
out.remove()
return o
