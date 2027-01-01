// קבוצות בתחתית העמוד: כמה קבוצות זו מתחת לזו, זוג שאחד ממנו חסר בעמוד, סדר והחלפת צדדים, שמירה ופתיחה, וצד שכבר תפוס.
// בכל עימוד: כל התוכן נמצא פעם אחת, בלי חפיפה ובתוך הדף
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const model = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const mine = await import('ky/src/doc/mylayout.js')
const G = await import('ky/src/doc/notegroups.js')
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
const { prefs } = app,
  was = { ...prefs },
  host = css => {
    const e = document.createElement('div')
    e.style.cssText = css
    document.body.append(e)
    return e
  },
  measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:0;top:0;z-index:99999')
const VOC = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' '),
  MARK = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnop'
const words = (n, mark) =>
  Array.from({ length: n }, (_, i) => VOC[(i * 7 + n) % VOC.length] + ' ' + mark + (i + 1) + '.').join(' ')
// עמוד: [מילים בגוף, [[מערכת, מילים]...]]; כל עמוד מתחיל אחרי מעבר עמוד
function docOf(pages) {
  const blocks = []
  let k = 0
  pages.forEach(([size, notes], p) => {
    const parts = [S.text(words(size, 'z' + p + 'x') + ' ')]
    for (const [sys, n] of notes) {
      parts.push(S.nodes.note.create({ id: 'n' + k, sys }, S.text(words(n, MARK[k]))), S.text(' '))
      k++
    }
    if (p) blocks.push(S.nodes.page_break.create())
    blocks.push(S.nodes.paragraph.create({ id: 'p' + p }, parts))
  })
  return S.nodes.doc.create(null, blocks)
}
function faults(r, pages) {
  const bad = [],
    whole = r.pages
      .map(p => {
        const c = p.cloneNode(true)
        c.querySelectorAll('.flow-catch').forEach(e => e.remove())
        return c.textContent
      })
      .join(' ')
  const count = (mark, n) => {
    const seen = new Map()
    for (const m of whole.matchAll(new RegExp('(?<![A-Za-z])' + mark + '(\\d+)\\.', 'g')))
      seen.set(+m[1], (seen.get(+m[1]) || 0) + 1)
    for (let i = 1; i <= n; i++) if (seen.get(i) !== 1) bad.push(mark + i + ':' + (seen.get(i) || 0))
  }
  let k = 0
  pages.forEach(([size, notes], p) => {
    count('z' + p + 'x', size)
    for (const [, n] of notes) count(MARK[k++], n)
  })
  r.pages.forEach((page, i) => {
    const P = page.getBoundingClientRect(),
      walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT),
      boxes = []
    for (let t; (t = walk.nextNode());) {
      if (!t.data.trim()) continue
      const range = new Range()
      range.selectNodeContents(t)
      for (const b of range.getClientRects()) {
        if (b.width < 6) continue
        if (b.bottom > P.bottom + 1 || b.left < P.left - 1 || b.right > P.right + 1) bad.push('outside ' + i)
        boxes.push([b.left, b.top + b.height * 0.3, b.right, b.bottom - b.height * 0.3])
      }
    }
    for (let a = 0; a < boxes.length; a++)
      for (let b = a + 1; b < boxes.length; b++) {
        const [x, y] = [boxes[a], boxes[b]]
        if (Math.min(x[2], y[2]) - Math.max(x[0], y[0]) > 3 && Math.min(x[3], y[3]) - Math.max(x[1], y[1]) > 1)
          bad.push('overlap ' + i)
      }
  })
  return [...new Set(bad)].slice(0, 5)
}
// מה יש בתחתית כל עמוד, מלמעלה למטה: בכל רצועה – האות של הביאורים בכל טור, מימין לשמאל
const bands = r =>
  r.pages.map(p =>
    [...p.querySelectorAll('.flow-notesbox > .flow-band:not(.flow-titles)')]
      .map(b =>
        [...b.children]
          .map(c =>
            [...new Set([...c.textContent.matchAll(/(?<![A-Za-z0-9])([A-Za-z])\d+\./g)].map(m => m[1]))].join('')
          )
          .join('|')
      )
      .join(' / ')
  )
const five = tpl => {
  const meta = model.newDocMeta('בדיקה')
  model.switchTemplate(meta, tpl)
  const sys = ['g1', 'g2', 'g3', 'g4', 'g5'],
    base = meta.layout.sections.find(s => s.position === 'bottom')
  for (const s of meta.layout.sections) if (s.position === 'bottom') s.position = 'hidden'
  sys.forEach((id, i) => {
    meta.systems.push({ ...meta.systems[0], id, name: 'מדור ' + (i + 1), role: 'foot' })
    meta.layout.sections.push({
      ...base,
      ...{ id: 'y' + i, title: 'מדור ' + (i + 1), systems: [id], position: 'bottom', columns: 1 },
      ...{ showTitle: true, runIn: true, fontSize: 9 }
    })
  })
  meta.layout.groups = {
    pairs: [
      ['y0', 'y1'],
      ['y2', 'y3']
    ]
  }
  return meta
}
// ארבעת העמודים שבמפרט: חבר חסר, קבוצה ריקה, מדור יחיד, וכולם יחד
const PAGES = [
  [
    40,
    [
      ['g2', 50],
      ['g3', 40],
      ['g4', 25],
      ['g5', 30]
    ]
  ],
  [
    40,
    [
      ['g3', 20],
      ['g4', 45],
      ['g5', 30]
    ]
  ],
  [40, [['g5', 60]]],
  [
    40,
    [
      ['g1', 60],
      ['g2', 20],
      ['g3', 40],
      ['g4', 40],
      ['g5', 30]
    ]
  ],
  [40, [['g1', 50]]]
]
const LONG = [
  [
    500,
    [
      ['g5', 90],
      ['g1', 300],
      ['g2', 120],
      ['g3', 200],
      ['g4', 260],
      ['g5', 250],
      ['g2', 200]
    ]
  ]
]
const run = async (meta, pages, opts = {}) => {
  const r = await layoutDocument(docOf(pages), meta, measure, out, opts)
  return { r, bad: faults(r, pages) }
}
const names = L => G.groupsOf(L)?.map(g => g.map(s => s.id).join('+')) ?? null
const o = {}
try {
  Object.assign(prefs, { layoutEngine: 'lines', linesSides: 'on', bookFill: 'on', noteGaps: 'on', bookSides: 'on' })
  delete prefs.soloNotes
  for (const tpl of ['sa', 'gemara', 'mb', 'regular']) {
    const meta = five(tpl),
      { r, bad } = await run(meta, PAGES),
      long = await run(meta, LONG)
    o[tpl] = { engine: r.engine, bad, bands: bands(r), long: [long.r.pages.length, long.bad] }
  }
  // קבוצה חסרה לא משאירה רווח: מדור יחיד באותו גובה כמו כשהקבוצות שלפניו לא קיימות בכלל
  {
    const height = r => r.pages[0].querySelector('.flow-notesbox').getBoundingClientRect().height,
      one = [[40, [['g5', 60]]]],
      meta = five('sa'),
      full = height((await run(meta, one)).r)
    meta.layout.sections = meta.layout.sections.filter(s => !/^y[0-3]$/.test(s.id))
    meta.layout.groups.pairs = []
    o.noSpace = Math.abs(full - height((await run(meta, one)).r)) < 0.5
  }
  // בחירת הטורים של מדור יחיד, גם אחרי שמירה ופתיחה
  {
    const meta = five('sa')
    meta.layout.sections.find(s => s.id === 'y4').columns = 2
    const rec = mine.checkRecord(JSON.parse(JSON.stringify(mine.layoutToRecord(meta, 'א')))),
      back = mine.layoutFromRecord(rec, meta.systems)
    o.saved = [names(back), back.sections.find(s => s.id === 'y4').columns]
    meta.layout = back
    o.two = bands((await run(meta, [PAGES[2]])).r)
    // עימוד חוזר אחרי שינוי זהה לעימוד מההתחלה
    const reuse = {},
      flat = r => r.pages.map(p => p.innerHTML).join('#'),
      more = PAGES.map((p, i) => (i === 3 ? [p[0], p[1].map(([s, n]) => [s, n + 9])] : p))
    await run(meta, PAGES, { reuse })
    const again = flat((await run(meta, more, { reuse })).r)
    o.again = again === flat((await run(meta, more)).r)
  }
  // כל מפריד ושם מעל קבוצה
  {
    const meta = five('sa')
    for (const [id, sep] of [
      ['y0', 'double'],
      ['y4', 'torah']
    ])
      meta.layout.sections.find(s => s.id === id).sep = sep
    o.marks = (await run(meta, PAGES)).bad
  }
  // פירוש יחיד שעומד בשני הצדדים: השומר מתחת לטור שבו הקריאה נגמרת, ואין שומר למי שחסר בעמוד
  {
    const meta = model.newDocMeta('בדיקה')
    model.switchTemplate(meta, 'nehardea')
    o.soloOn = meta.layout.sections.filter(s => s.soloWrap).map(s => s.id)
    const [main, ext] = ['x1', 'x2'].map(id => meta.layout.sections.find(s => s.id === id))
    main.soloWrap = ext.soloWrap = true
    main.catchword = true // בתבנית יש שומר רק בגוף ובפירוש החיצוני
    for (const [name, s] of [
      ['first', main],
      ['second', ext]
    ]) {
      // הציון בראש העמוד, כדי שהפירוש יתחיל בו
      const note = S.nodes.note.create({ id: 'n0', sys: s.systems[0] }, S.text(words(1000, 'A'))),
        text = S.nodes.paragraph.create({ id: 'p0' }, [S.text('פתיחה '), note, S.text(' ' + words(460, 'z'))]),
        r = await layoutDocument(S.nodes.doc.create(null, [text]), meta, measure, out, {}),
        page = r.pages[0],
        used = [...page.querySelectorAll('.flow-side')],
        marks = [...page.querySelectorAll('.flow-catch')],
        last = page.querySelector(name === 'first' ? '.side-b' : '.side-a')?.getBoundingClientRect()
      o['catch ' + name] = [
        used.length,
        marks.some(e => {
          const b = e.getBoundingClientRect()
          return last && b.left >= last.left - 2 && b.right <= last.right + 2
        })
      ]
    }
  }
} finally {
  for (const k of Object.keys(prefs)) if (!(k in was)) delete prefs[k]
  Object.assign(prefs, was)
  measure.remove()
  out.remove()
}

// הפעולות: סדר, צירוף, החלפה ופירוק; מדור שכבר בזוג לא מצטרף לזוג נוסף
{
  const { layout: L } = five('sa'),
    log = (o.actions = [names(L)]),
    did = x => log.push([x, ...names(L)])
  did(G.moveGroup(L, 'y4', -1))
  did(G.moveGroup(L, 'y0', -1))
  G.swapPair(L, 'y2')
  did('swap')
  did(G.joinPair(L, 'y4', 'y0'))
  G.splitPair(L, 'y1')
  did('split')
  did(G.joinPair(L, 'y4', 'y0'))
  o.kept = L.sections.length === new Set(L.sections.map(s => s.id)).size
}
// מעבר לקבוצות שומר על הזוג ועל מספר הטורים של התבנית
o.start = Object.fromEntries(
  ['mb', 'sa', 'gemara', 'regular', 'friedman'].map(t => {
    const L = model.readyLayout(t, model.newDocMeta('א').systems),
      before = names(L)
    G.startGroups(L)
    return [t, [before, names(L), L.sections.filter(s => s.position === 'bottom').map(s => s.columns)]]
  })
)
// צד תפוס: מי שהיה שם עובר, ואף פירוש לא נעלם
{
  const fresh = () => model.readyLayout('gemara', model.newDocMeta('א').systems),
    at = L => ['x1', 'x2', 'x3'].map(id => L.sections.find(s => s.id === id).position),
    sec = (L, id) => L.sections.find(s => s.id === id)
  const a = fresh()
  G.setPosition(a, sec(a, 'x1'), 'outer')
  const b = fresh()
  G.setPosition(b, sec(b, 'x3'), 'inner')
  const c = fresh()
  sec(c, 'x2').position = 'bottom'
  G.setPosition(c, sec(c, 'x3'), 'inner')
  const d = fresh()
  sec(d, 'x3').position = 'inner'
  o.sides = [at(a), at(b), at(c), G.sharesSide(d, sec(d, 'x3')), G.sharesSide(d, sec(d, 'x2'))]
}
// קובץ עם זוגות לא תקינים, ותבנית מגרסה 0.3.88
{
  const meta = five('sa')
  meta.layout.groups.pairs = [['y0', 'y1'], ['y1', 'y2'], ['y2', 'אין'], ['y3', 'y3'], 'x', ['y3', 'y4']]
  o.cleaned = mine.checkRecord(JSON.parse(JSON.stringify(mine.layoutToRecord(meta, 'א')))).layout.groups.pairs
  const old = five('sa').layout
  delete old.groups
  old.sections.find(s => s.id === 'y3').pair = 'right'
  old.sections.find(s => s.id === 'y0').pair = 'left'
  o.old = names(old)
}
// המסך: סידור, העלאה, צירוף ופירוק בלחיצות
{
  const { bottomGroups } = await import('ky/src/ui/dialogs/settings/notegroups.js')
  Object.assign(prefs, { layoutEngine: 'lines', linesSides: 'on' })
  const meta = five('sa'),
    L = meta.layout,
    box = document.createElement('div')
  document.body.append(box)
  let changes = 0
  const draw = () => box.replaceChildren(bottomGroups(L, { changed: () => changes++, redraw: draw }))
  const press = (id, text) =>
    [...box.querySelectorAll('[data-group="' + id + '"] button')].find(b => b.textContent === text).click()
  draw()
  const steps = (o.panel = [])
  press('y4', '▲')
  steps.push(names(L))
  press('y0', '⇄')
  steps.push(names(L))
  press('y1', 'פירוק')
  steps.push(names(L))
  const join = box.querySelector('[data-group="y4"] select[aria-label^="בן זוג"]')
  o.offers = [...join.options].map(x => x.value)
  join.value = 'y0'
  join.dispatchEvent(new Event('change'))
  steps.push(names(L), changes)
  ;[...box.querySelectorAll('.ng > button')].at(-1).click()
  steps.push(names(L), !!box.querySelector('.ng-list'))
  box.remove()
  Object.assign(prefs, was)
}
return o
