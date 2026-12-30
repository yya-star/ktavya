// מנוע השורות – ביאורים ברצף, מפריד לכל מערכת, וביאורים צמודים לגוף בעמוד קצר
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const o = {}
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
const note = (sys, n) => S.nodes.note.create({ id: newId('n'), sys }, S.text(words(n)))
const para = (...c) => S.nodes.paragraph.create({ id: newId() }, c)
const text = n =>
  Array.from({ length: n }, (_, i) =>
    para(
      S.text(words(25)),
      note('s1', 6 + ((i * 7) % 40)),
      S.text(' ' + words(20)),
      note(i % 3 ? 's1' : 's2', 12),
      S.text(' ' + words(15))
    )
  )
const docOf = kids => S.nodes.doc.create(null, kids)
const metaOf = (columns, change) => {
  const m = newDocMeta('בדיקה')
  m.layout = templateLayout('regular', m.systems)
  for (const s of m.layout.sections) if (s.position === 'bottom') Object.assign(s, { runIn: true, columns })
  change?.(m)
  return m
}
const run = (engine, d, m) => {
  app.prefs.layoutEngine = engine
  return layoutDocument(d, m, measure, out, {})
}
const range = document.createRange()
// השורות של הביאורים כמו שהן נראות, ואורך הטקסט
const lines = pages => {
  const all = []
  for (const lane of pages.flatMap(p => [...p.querySelectorAll('.flow-lane')])) {
    const walk = document.createTreeWalker(lane, NodeFilter.SHOW_TEXT)
    let y = null,
      s = ''
    for (let n; (n = walk.nextNode());)
      for (const m of n.data.matchAll(/[^\s־-]+[־-]*/g)) {
        range.setStart(n, m.index)
        range.setEnd(n, m.index + m[0].length)
        const r = range.getClientRects()[0],
          mid = r.top + r.height / 2
        if (y != null && Math.abs(mid - y) > 8) {
          all.push(s)
          s = ''
        }
        y = mid
        s += m[0]
      }
    all.push(s)
  }
  return all
}
const inPage = pages =>
  pages.every(p => {
    const f = p.querySelector('.flow-frame').getBoundingClientRect(),
      n = p.querySelector('.flow-notesbox')?.getBoundingClientRect(),
      low = Math.max(...[...p.querySelectorAll('.flow-bodybox .ln')].map(l => l.getBoundingClientRect().bottom))
    return low <= (n?.top ?? f.bottom) + 1 && (!n || n.bottom <= f.bottom + 1)
  })

const doc = docOf(text(45))
for (const columns of [1, 2]) {
  const m = metaOf(columns),
    a = await run('book', doc, m),
    la = a.pages.map(p => lines([p]))
  const b = await run('lines', doc, m),
    lb = b.pages.map(p => lines([p]))
  o['cols' + columns] = {
    engine: b.engine === 'lines' && !b.fallback,
    pagesClose: Math.abs(a.pages.length - b.pages.length) <= 1,
    text: la.flat().join('').length === lb.flat().join('').length,
    // עד שבאחד העמודים נכנסת שורה נוספת; משם הרצף נשבר ממקום אחר
    sameLines: [0, 1, 2, 3].every(i => la[i].every((x, k) => k >= lb[i].length || x === lb[i][k])),
    inPage: inPage(b.pages),
    shared: [...out.querySelectorAll('.ln.run')].some(l => l.children.length > 1),
    // ביאור מתחיל בעמוד של הציון שלו
    starts: b.pages.every(p =>
      [...p.querySelectorAll('.flow-bodybox .nmark')].every(k =>
        p.querySelector('.flow-notesbox .flow-piece[data-flow-id="' + k.dataset.nid + '"][data-from="0"]')
      )
    ),
    // שורה שהביאור נמשך אחריה מלאה עד הסוף; האחרונה בעמוד שנגמר בסוף ביאור – לא נמתחת
    full: [...out.querySelectorAll('.ln.run')].every(l => {
      if (l.style.textAlignLast !== 'justify') return true
      range.selectNodeContents(l)
      return Math.abs(range.getBoundingClientRect().width - l.getBoundingClientRect().width) < 2
    }),
    // גובה השורה כמו שנמדד, או יותר ממנו: מה שמוסיפים כדי שהטורים ייגמרו באותו קו (layout/lines/notes.js WIDER)
    heights: [...out.querySelectorAll('.ln.run')].every(l => {
      const h = l.getBoundingClientRect().height
      l.style.height = ''
      const real = l.getBoundingClientRect().height
      l.style.height = h + 'px'
      return h > real - 0.05 && h <= real + (columns > 1 ? Math.min(2.6, real * 0.14) : 0) + 0.05
    })
  }
}
// ההגדרה ב"למפתחים" – כל ביאור בשורה חדשה
app.prefs.notesRunIn = 'off'
const off = await run('lines', doc, metaOf(1))
o.off = off.engine === 'lines' && !out.querySelector('.ln.run')
app.prefs.notesRunIn = 'on'

// מפריד משלו לכל מערכת: לפני הביאור הראשון שלה, וגם בראש העמוד
const ruled = await run(
  'lines',
  docOf(text(12)),
  metaOf(1, m => {
    m.systems[0].separator = 'full'
    m.systems[1].separator = 'stars'
  })
)
o.rules = ruled.pages.every(p => p.querySelector('.flow-lane').firstElementChild.classList.contains('ln-rule'))
o.ruleKinds = [...new Set([...out.querySelectorAll('.ln-rule > .pw-sep')].map(e => e.dataset.k))].sort().join()
o.rulesInPage = inPage(ruled.pages)

// עמוד קצר
const gapOf = async notesShort => {
  const r = await run(
      'lines',
      docOf(text(3)),
      metaOf(1, m => (m.layout.notesShort = notesShort))
    ),
    p = r.pages.at(-1),
    last = [...p.querySelectorAll('.flow-bodybox .ln')].at(-1).getBoundingClientRect().bottom
  return p.querySelector('.flow-notesbox').getBoundingClientRect().top - last
}
o.shortPage = (await gapOf('page')) > 200
o.shortBody = (await gapOf('body')) < 25
app.prefs.layoutEngine = 'book'
measure.remove()
out.remove()
return o
