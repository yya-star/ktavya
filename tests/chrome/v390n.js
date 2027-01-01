// תוספות לכל מפרש, במנוע השורות: כל הגדרה משנה את העמודים כמו שהיא אומרת, בלי לאבד טקסט ובלי חפיפה, ונשמרת בתבנית
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const model = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { startGroups } = await import('ky/src/doc/notegroups.js')
const mine = await import('ky/src/doc/mylayout.js')
const { leadRange } = await import('ky/src/editor/plugins.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { makeDraft } = await import('ky/src/ui/dialogs/layoutmaker/draft.js')
const { SIMPLE } = await import('ky/src/ui/dialogs/layoutmaker/simple.js')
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
const VOC = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const words = (n, mark) =>
  Array.from({ length: n }, (_, i) => VOC[(i * 7 + n) % VOC.length] + ' ' + mark + (i + 1) + '.').join(' ')
const note = (id, sys, text) => S.nodes.note.create({ id, sys }, S.text(text))
const P = (id, ...parts) =>
  S.nodes.paragraph.create(
    { id },
    parts.map(x => (typeof x === 'string' ? S.text(x) : x))
  )
const doc = S.nodes.doc.create(null, [
  S.nodes.heading.create({ id: 'h', level: 2 }, S.text('סימן א')),
  P(
    'p1',
    words(60, 'z') + ' ',
    note('a1', 's1', words(40, 'A')),
    note('a2', 's1', words(25, 'B')),
    ' ' + words(50, 'y') + ' ',
    note('a3', 's1', words(30, 'C')),
    ' סוף'
  ),
  P(
    'p2',
    words(90, 'x') + ' ',
    note('b1', 's3', 'בְּרֵאשִׁ֖ית בָּרָ֣א ' + words(60, 'D')),
    ' סוף ',
    note('b2', 's3', words(50, 'E'))
  )
])
const COUNTS = { z: 60, y: 50, x: 90, A: 40, B: 25, C: 30, D: 60, E: 50 }
function faults(r) {
  const bad = [],
    whole = r.pages.map(p => p.textContent).join(' ')
  for (const [mark, n] of Object.entries(COUNTS))
    for (let i = 1; i <= n; i++) {
      const k = whole.match(new RegExp('(?<![A-Za-z])' + mark + i + '\\.', 'g'))?.length || 0
      if (k !== 1) bad.push(mark + i + ':' + k)
    }
  r.pages.forEach((page, k) => {
    const walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT),
      boxes = []
    for (let t; (t = walk.nextNode());) {
      if (!t.data.trim()) continue
      const range = new Range()
      range.selectNodeContents(t)
      for (const b of range.getClientRects())
        if (b.width > 6) boxes.push([b.left, b.top + b.height * 0.3, b.right, b.bottom - b.height * 0.3])
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, b] = [boxes[i], boxes[j]]
        if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 3 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1)
          bad.push('overlap ' + k)
      }
  })
  return [...new Set(bad)].slice(0, 4)
}
const o = { bad: {} }
const make = async (name, change, tpl = 'regular') => {
  const meta = model.newDocMeta('א')
  model.switchTemplate(meta, tpl)
  startGroups(meta.layout)
  const by = id => meta.layout.sections.find(s => s.systems.includes(id))
  Object.assign(by('s1'), { runIn: false, showTitle: true, title: 'ראשון' })
  change(by('s1'), by('s3'), meta.layout)
  const r = await layoutDocument(doc, meta, measure, out, {}),
    bad = faults(r)
  if (bad.length || r.engine !== 'lines') o.bad[name] = [r.engine, bad]
  return { r, meta }
}
const linesOf = id =>
  [...out.querySelectorAll('.flow-piece')]
    .filter(e => e.dataset.flowId === id)
    .flatMap(e => [...(e.querySelectorAll('.ln').length ? e.querySelectorAll('.ln') : [e.closest('.ln')])])
const topOf = id => linesOf(id)[0].getBoundingClientRect().top,
  endOf = id => linesOf(id).at(-1).getBoundingClientRect().bottom
const styleOf = id => getComputedStyle([...out.querySelectorAll('.flow-note')].find(e => e.dataset.nid === id))
try {
  Object.assign(prefs, { layoutEngine: 'lines', linesSides: 'on', bookFill: 'on', noteGaps: 'on', bookSides: 'on' })
  await make('base', () => {})
  const gap = topOf('a3') - endOf('a2'),
    apart = linesOf('a2')[0] !== linesOf('a1').at(-1),
    { textIndent } = styleOf('a1')
  await make('noteGap', a => (a.noteGap = 6))
  o.noteGap = Math.abs(topOf('a3') - endOf('a2') - (6 * 96) / 25.4) < 1.5 && gap < 12
  await make('joinSame', a => (a.joinSame = true))
  o.joinSame = [apart, linesOf('a2')[0] === linesOf('a1').at(-1), linesOf('a3')[0] !== linesOf('a2').at(-1)]
  await make('firstIndent', a => (a.firstIndent = 3))
  const ink = l => {
    const r = new Range()
    r.selectNodeContents(l)
    return r.getBoundingClientRect().right
  }
  o.firstIndent = [textIndent, ink(linesOf('a1')[1]) - ink(linesOf('a1')[0]) > 20]
  await make('letters', a => Object.assign(a, { color: '#884422', bold: true }))
  o.letters = [styleOf('a1').color, styleOf('a1').fontWeight, styleOf('b1').fontWeight]
  await make('nikud', (a, b) => (b.points = 'nikud'))
  o.nikud = out.textContent.includes('בְּרֵאשִׁית בָּרָא')
  await make('none', (a, b) => (b.points = 'none'))
  o.none = out.textContent.includes('בראשית ברא')
  await make('columns', (a, b) => Object.assign(b, { columns: 2, colGap: 12, colRule: true }))
  const row = out.querySelector('.note-ruled'),
    [c1, c2] = [...(row?.children || [])].map(e => e.getBoundingClientRect())
  o.columns = !!row && Math.abs(c1.left - c2.right - (12 * 96) / 25.4) < 1
  const { meta } = await make('title', a =>
    Object.assign(a, { titleFont: 'David Libre', titleSize: 18, titleAlign: 'right' })
  )
  const t = getComputedStyle(out.querySelector('.flow-titles'))
  o.title = [t.fontFamily.includes('David Libre'), Math.round((parseFloat(t.fontSize) * 72) / 96), t.textAlign]
  await make('opener', (a, b, L) => (L.body.opener = 2))
  const cap2 = parseFloat(out.querySelector('.ln-cap')?.style.fontSize)
  await make('opener4', (a, b, L) => (L.body.opener = 4))
  o.opener = [
    out.querySelectorAll('.ln-cap').length,
    parseFloat(out.querySelector('.ln-cap')?.style.fontSize) > cap2 * 1.4
  ]
  // פסקה קצרה מאות הפתיחה, גם ליד פירושים וגם כששורה אחרונה במרכז: הבאה מתחילה מתחת לאות
  o.short = []
  for (const tpl of ['regular', 'gemara']) {
    const m = model.newDocMeta('א'),
      small = S.nodes.doc.create(null, [
        S.nodes.heading.create({ id: 'h', level: 2 }, S.text('סימן א')),
        P('s1', 'מעשה קצר ', note('q1', 's1', words(30, 'A'))),
        P('s2', words(40, 'z'))
      ])
    model.switchTemplate(m, tpl)
    Object.assign(m.layout.body, { opener: 4, lastCenter: true })
    const r = await layoutDocument(small, m, measure, out, {}),
      cap = out.querySelector('.ln-cap').getBoundingClientRect(),
      next = linesOf('s2')[0].getBoundingClientRect()
    o.short.push([r.engine, next.top >= cap.top + cap.height * 0.6, cap.width < 60])
  }
  // מדור בשוליים צרים, הזחה תלויה בהם, ושורות פתיחה לפירוש אחד בלבד
  const narrow = async change => {
    const m = model.newDocMeta('א')
    model.switchTemplate(m, 'sa')
    m.layout.sections.find(s => s.systems.includes('s3')).position = 'margin'
    change(m.layout.sections)
    const r = await layoutDocument(doc, m, measure, out, {}),
      { left, right } = r.pages[0].getBoundingClientRect()
    return [
      r.engine,
      faults(r),
      [...r.pages[0].querySelectorAll('.flow-margin .ln')].every(e => {
        const b = e.getBoundingClientRect()
        return b.left > left && b.right < right
      })
    ]
  }
  o.margin = await narrow(list =>
    Object.assign(
      list.find(s => s.systems.includes('s3')),
      { marginSide: 'outer', runIn: false, firstIndent: -1 }
    )
  )
  o.oneCrown = await narrow(list => (list[0].crown = 4))
  for (const tpl of ['mb', 'gemara', 'sa'])
    await make(
      'all ' + tpl,
      (a, b, L) => {
        for (const s of [a, b])
          Object.assign(s, {
            noteGap: 2,
            startLines: 4,
            color: '#333333',
            bold: true,
            titleFont: 'David Libre',
            titleSize: 14,
            joinSame: true,
            firstIndent: 1
          })
        L.body.opener = 3
      },
      tpl
    )
  // כל השדות נשמרים בתבנית, וערכים חריגים מוסרים
  Object.assign(meta.layout.sections[0], {
    color: 'red;x',
    noteGap: 500,
    points: 'x',
    startLines: 3,
    joinSame: true,
    colRule: true
  })
  const back = mine.checkRecord(JSON.parse(JSON.stringify(mine.layoutToRecord(meta, 'א')))).layout.sections[0]
  o.saved = [
    'color',
    'noteGap',
    'points',
    'startLines',
    'joinSame',
    'colRule',
    'titleFont',
    'titleSize',
    'titleAlign'
  ].map(k => back[k] ?? null)
} finally {
  for (const k of Object.keys(prefs)) if (!(k in was)) delete prefs[k]
  Object.assign(prefs, was)
  measure.remove()
  out.remove()
}
const said = (t, u) => {
  const r = leadRange(S.nodes.paragraph.create(null, S.text(t)), 0, u)
  return r ? t.slice(0, r.to) : null
}
const { shownChars, storedChars } = await import('ky/src/doc/leadto.js')
o.lead = [
  said('דיבור המתחיל – פירוש הדבר. עוד', '-'),
  said('דיבור: המתחיל – פירוש. עוד', '.'),
  said('דיבור: המתחיל – פירוש. עוד', '. '),
  said('מילה-מחוברת וכו׳, עוד', ',-'),
  said('בלי סימן', '!')
]
o.chars = ['', '.:', '.', ' - ', ',,;'].map(x => [storedChars(x), shownChars(storedChars(x))])
// כל המפרשים בבת אחת
{
  addTab(makeTab(example('mb-right').doc, example('mb-right').meta))
  await new Promise(r => setTimeout(r, 400))
  const d = makeDraft(app.meta, null)
  d.start('gemara')
  const box = document.createElement('div'),
    ctx = {
      meta: d.meta,
      organized: true,
      asks: () => true,
      nameOf: s => s.title,
      colorOf: () => '',
      changed: d.commit,
      paint() {},
      redraw() {},
      setMark() {}
    },
    press = t => {
      box.replaceChildren(...SIMPLE.notes(ctx).filter(Boolean))
      ;[...box.querySelectorAll('.lw-all button')].find(b => b.textContent === t).click()
    }
  press('אותיות מרובעות')
  press('75%')
  const list = d.meta.layout.sections.filter(s => s.systems.length && !['margin', 'hidden'].includes(s.position))
  o.all = [[...new Set(list.map(s => s.font))], [...new Set(list.map(s => s.fontSize))], d.meta.styles.para.body.size]
}
return o
