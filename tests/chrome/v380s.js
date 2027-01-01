// "שולחן ערוך" עם פירושי צד ארוכים, ומשנה ברורה במנוע השורות: עמודים מלאים, שמות המדורים, שורה שלפני מעבר שורה,
// אות בודדת בסוף עמוד, והערה שבתוך פירוש – בעמוד של הציון שלה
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
  out = div('position:absolute;left:0;top:0'),
  o = { over: 0 }
let ids = 0,
  seed = 7
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים בשעת העריכה'.split(' ')
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const T = n => S.text(Array.from({ length: n }, () => voc[(rnd() * voc.length) | 0]).join(' ') + ' ')
const id = () => 'n' + ++ids
const note = (sys, ...kids) => S.nodes.note.create({ id: id(), sys }, kids)
const para = (...kids) => S.nodes.paragraph.create({ id: id() }, kids)
const docOf = (...kids) => S.nodes.doc.create(null, kids)
const metaOf = (tpl, change) => {
  const meta = newDocMeta('ב')
  switchTemplate(meta, tpl)
  change?.(meta)
  return meta
}
const run = async (doc, mode, meta = metaOf('sa')) => {
  Object.assign(app.prefs, { bookFill: mode, bookPair: mode, noteGaps: mode, bookSides: mode })
  out.replaceChildren()
  const got = await layoutDocument(doc, meta, measure, out)
  // פירוש שעמוד שלם של פירוש אחר קדם לו מתחיל בעמוד הבא, ועל זה יש הודעה. שום הודעה אחרת לא צפויה
  const late = got.issues.filter(i => i.kind === 'late').length
  o.issues = (o.issues || 0) + got.issues.length - late
  o.late = (o.late || 0) + late
  // קטע שיורד מתחת לאזור הטקסט
  if (mode === 'on')
    for (const p of got.pages) {
      const { bottom } = p.querySelector('.flow-frame').getBoundingClientRect()
      if ([...p.querySelectorAll('.flow-piece')].some(e => box(e).bottom > bottom + 1.5)) o.over = (o.over || 0) + 1
    }
  return got.pages
}
const box = e => e.getBoundingClientRect()
// חלק העמוד שמתחת לתוכן האחרון, ביחס לעמוד המלא ביותר
const ends = pages =>
  pages.map(p => Math.max(...[...p.querySelectorAll('.flow-piece')].map(e => box(e).bottom)) - box(p).top)
const least = pages => {
  const list = ends(pages)
  return Math.min(...list.slice(0, -1)) / Math.max(...list)
}
const text = pages => pages.map(p => [...p.querySelectorAll('.flow-piece')].map(e => e.textContent).join('')).join('')
const count = pages => text(pages).replace(/\s+/g, '').length

// 1. עמודים קצרים: שורה בגוף שבאמצעה ציון של פירוש ארוך מעמוד
const long = docOf(
  ...Array.from({ length: 7 }, (_, i) =>
    para(
      T(35),
      note('s1', T(60)),
      T(9),
      note('s2', T(i % 2 ? 900 : 120)),
      T(4),
      note('s2', T(80)),
      T(30),
      note('s1', T(90)),
      T(20)
    )
  )
)
const before = await run(long, 'off'),
  was = least(before),
  size = count(before)
const after = await run(long, 'on'),
  now = least(after)
o.shortBefore = was < 0.85
o.full = now > 0.93
o.allText = count(after) === size

// 2. שמות המדורים בראש פירושי הצד – לפי ההגדרה של המדור, ולא כשהמתג כבוי
const names = pages => [...pages[0].querySelectorAll('.flow-side-title')].map(e => e.textContent)
const titled = metaOf('sa', m => {
  m.layout.sections.find(s => s.id === 'x1').title = 'פירוש ראשון'
  m.layout.sections.find(s => s.id === 'x2').title = 'פירוש שני'
})
const pages = await run(long, 'on', titled)
o.titles = names(pages).sort()
const [head] = pages[0].querySelectorAll('.flow-side-title')
o.above = box(head).bottom <= box(head.nextElementSibling).top + 1
o.noTitle = names(
  await run(
    long,
    'on',
    metaOf('sa', m => m.layout.sections.forEach(s => (s.showTitle = false)))
  )
).length
o.titleOff = names(await run(long, 'off', titled)).length

// 3. שורה קצרה לפני מעבר שורה, בפירוש שממשיך לעמוד הבא, לא נמתחת; השורה האחרונה בעמוד – כן
const lines = Array.from({ length: 90 }, () => [T(3), S.nodes.hard_break.create()]).flat()
const broken = docOf(para(T(12), note('s1', ...lines, T(400)), T(20)))
const widest = pages => {
  let most = 0
  for (const e of pages[0].querySelectorAll('.flow-side .flow-note, .flow-wide .flow-note'))
    for (const br of e.querySelectorAll('br')) {
      const r = document.createRange()
      r.selectNodeContents(e)
      r.setEndBefore(br)
      if (br.previousSibling?.nodeType === 1) r.setEndBefore(br.previousSibling)
      const rects = [...r.getClientRects()].filter(x => x.width > 1),
        row = rects.filter(x => Math.abs(x.top - rects.at(-1).top) < 4)
      if (!row.length) continue
      const width = Math.max(...row.map(x => x.right)) - Math.min(...row.map(x => x.left))
      most = Math.max(most, width / e.closest('.flow-lane, .flow-side').clientWidth)
    }
  return Math.round(most * 100) / 100
}
const heightOf = {},
  plain = metaOf('sa', m => m.layout.sections.forEach(s => (s.showTitle = false))),
  tall = async mode => {
    const pages = await run(broken, mode, plain)
    heightOf[mode] = ends(pages)[0]
    return widest(pages)
  }
const stretched = await tall('off'),
  natural = await tall('on')
o.stretchedBefore = stretched > 0.9
o.notStretched = natural < 0.8
// בלי שורות ריקות שנוספו
o.sameHeight = Math.abs(heightOf.on - heightOf.off) < 3

// 4. אות של סעיף לא נשארת לבדה בסוף העמוד, כשאחריה פירוש שאין לו מקום
const lonely = []
for (const n of [150, 170, 190, 210, 230, 250]) {
  const letter = docOf(
    para(T(60), note('s1', T(n)), T(20)),
    para(S.text('ב '), note('s2', T(1500)), T(3), note('s1', T(500)), T(60))
  )
  for (const p of await run(letter, 'on'))
    for (const e of p.querySelectorAll('.flow-wrap > .flow-piece')) if (e.textContent.trim().length < 4) lonely.push(n)
}
o.lonely = lonely

// 5. הערה בתוך פירוש שנמשך כמה עמודים – בעמוד של הציון שלה, וכולן מופיעות לפי הסדר
const parts = Array.from({ length: 30 }, (_, i) => [T(60), note('s4', S.text('הערה' + (i + 1) + '# '), T(6))]).flat()
const deep = docOf(
  para(T(15), note('s2', ...parts, T(20)), T(40)),
  para(T(80), note('s4', S.text('הערה31# '), T(5)), T(200))
)
const deepPages = await run(deep, 'on')
const found = []
let apart = 0
for (const p of deepPages) {
  const own = [...p.querySelectorAll('.flow-notesbox .flow-piece')]
    .map(e => e.textContent.match(/הערה(\d+)#/)?.[1])
    .filter(Boolean)
  found.push(...own)
  const marks = p.querySelectorAll(
    '.flow-side .nmark, .flow-pair .nmark, .flow-wide .nmark, .flow-wrap > .flow-piece .nmark'
  )
  if ([...marks].filter(m => m.closest('.flow-bodybox')).length < own.length) apart++
}
o.deep = [found.length, new Set(found).size, apart, deepPages.length > 1]

// כתיבה בסוף החיבור: העימוד החוזר ממשיך מאמצע הפירוש, ונותן אותם עמודים כמו עימוד מלא
const reuse = {},
  same = metaOf('sa'),
  relay = (d, options) => layoutDocument(d, same, measure, out, options)
const blocks = [...deep.content.content, ...Array.from({ length: 8 }, () => para(T(160)))],
  book = docOf(...blocks),
  edited = docOf(...blocks.slice(0, -1), para(T(120))),
  look = got => got.pages.map(p => p.querySelector('.flow-frame').textContent).join('|')
await relay(book, { reuse })
const again = await relay(edited, { reuse }),
  againText = look(again)
o.resumed = again.timing.reused > 0 && againText === look(await relay(edited, {}))

// 6. משנה ברורה, מנוע השורות: השורה הראשונה של סעיף ובה שני פירושים שאין להם מקום בשלמותם
app.prefs.layoutEngine = 'lines'
const mb = docOf(
  para(T(12), note('s1', T(40)), T(6), note('s2', T(30)), T(8)),
  para(T(3), note('s2', T(2500)), T(2), note('s1', T(300)), T(90))
)
const gapOf = pages => {
  const body = pages[0].querySelector('.flow-bodybox'),
    notes = pages[0].querySelector('.flow-notesbox')
  const bottom = Math.max(...[...body.querySelectorAll('.flow-piece')].map(e => box(e).bottom))
  return notes ? box(notes).top - bottom : Infinity
}
const mbPages = await run(mb, 'on', metaOf('mb'))
o.linesGap = gapOf(mbPages) < 60

// 7. גם במנוע השורות: הערה שבתוך פירוש – בעמוד של הציון שלה, וגם בעימוד חוזר
const apartOf = pages => {
  const mark = {},
    home = {}
  pages.forEach((p, i) => {
    for (const e of p.querySelectorAll('.nmark[data-nid]')) mark[e.dataset.nid] ??= i
    for (const e of p.querySelectorAll('.flow-notesbox [data-flow-id]')) home[e.dataset.flowId] ??= i
  })
  return Object.keys(home).filter(k => k in mark && mark[k] !== home[k]).length
}
const inner = await run(deep, 'on', metaOf('mb'))
o.linesInner = [apartOf(await run(deep, 'off', metaOf('mb'))) > 0, apartOf(inner), inner.length > 1]
const mbMeta = metaOf('mb'),
  kept = {},
  lay = (d, options) => layoutDocument(d, mbMeta, measure, out, options)
Object.assign(app.prefs, { bookFill: 'on', bookPair: 'on', noteGaps: 'on', bookSides: 'on' })
await lay(book, { reuse: kept })
const more = await lay(edited, { reuse: kept }),
  moreText = look(more)
o.linesResumed = more.timing.reused > 0 && moreText === look(await lay(edited, {}))

// 8. כותרת לא נשארת לבדה בעמוד, כשבשורה הראשונה שאחריה כמה פירושים ארוכים; השורה נחתכת לפני ציון, בלי לאבד טקסט
const alone = pages => pages.filter(p => !p.querySelector('.flow-notesbox .flow-piece') && count([p]) < 40).length
const opening = docOf(
  S.nodes.heading.create({ id: id(), level: 2 }, S.text('כותרת')),
  para(T(3), note('s1', T(700)), T(2), note('s2', T(1500)), T(2), note('s1', T(900)), T(2), note('s1', T(600)), T(80))
)
const open = await run(opening, 'on', metaOf('mb')),
  openText = count(open)
o.headAlone = alone(open)
o.cutLine = open[0].querySelectorAll('.flow-bodybox .flow-piece').length
o.openText = openText === count(await run(opening, 'off', metaOf('mb')))
// גם כשהכותרת נכנסת מעל המשך של ביאור ארוך, היא מחכה לעמוד שבו יש מקום לטקסט שלה
o.headLast = 0
for (const n of [1500, 1700, 1900, 2100]) {
  const after = docOf(
    para(T(20), note('s2', T(n)), T(10)),
    S.nodes.heading.create({ id: id(), level: 2 }, S.text('כותרת')),
    para(T(2), note('s1', T(300)), note('s2', T(900)), T(60))
  )
  for (const p of await run(after, 'on', metaOf('mb')))
    if ([...p.querySelectorAll('.flow-bodybox .flow-piece')].at(-1)?.querySelector('h1, h2, h3')) o.headLast++
}

// 9. עמוד שכולו המשך של ביאור, ונשאר בו מקום ריק: הביאור בראש העמוד; כשהמתג כבוי – בתחתית
const tail = docOf(para(T(20), note('s2', T(1500))))
const topOf = async mode => {
  const p = (await run(tail, mode, metaOf('mb'))).at(-1)
  return [
    p.querySelectorAll('.flow-bodybox .flow-piece').length,
    box(p.querySelector('.flow-notesbox')).top - box(p.querySelector('.flow-frame')).top < 40
  ]
}
o.tailTop = await topOf('on')
o.tailBefore = await topOf('off')
app.prefs.layoutEngine = 'book'
return o
