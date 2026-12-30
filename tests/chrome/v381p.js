// מראה הדפוס של "משנה ברורה" (doc/mblook.js mbPrint): שמות גדולים בלי קו, שער הציון לרוחב העמוד עם שם, רווח צר בין הטורים,
// והארוך יורד שתי שורות מתחת לקצר; מתג להסרה, ומה שלא משתנה – חיבור שכבר מעומד ובחירות של המשתמש
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const M = await import('ky/src/doc/model.js')
const { mbPrint } = await import('ky/src/doc/mblook.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const div = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = div('position:absolute;left:-30000px;top:0'),
  out = div('position:absolute;left:0;top:0'),
  o = {}
let ids = 0
const id = () => 'p' + ++ids
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const T = n => S.text(Array.from({ length: n }, (_, i) => voc[(i * 5 + n) % voc.length]).join(' ') + ' ')
const note = (sys, n) => S.nodes.note.create({ id: id(), sys }, [T(n)])
const para = (...kids) => S.nodes.paragraph.create({ id: id() }, kids)
const doc = S.nodes.doc.create(null, [
  S.nodes.heading.create({ id: id(), level: 2, numbered: false }, S.text('סימן א׳')),
  para(T(40), note('s1', 330), T(9), note('s2', 90), T(20), note('s3', 60), note('s4', 8)),
  para(T(260), note('s1', 80), note('s2', 210), T(9), note('s3', 12))
])
const pick = m => {
  const B = m.layout.body,
    x3 = m.layout.sections.find(s => s.id === 'x3')
  return [
    B.print ?? null,
    B.titleSize ?? null,
    B.pairGap ?? null,
    B.pairLines ?? null,
    B.noteGap ?? null,
    x3.columns,
    x3.sep ?? null
  ]
}
const fresh = look => {
  app.prefs.mbLook = look
  return M.applyBookPreset(M.newDocMeta('ספר'), 'mb')
}
Object.assign(app.prefs, { layoutEngine: 'lines', noteGaps: 'on' })

// 1. ברירת המחדל, ושני המראות הקודמים במתג
o.look = ['on', 'plain', 'off'].map(k => pick(fresh(k)))
const book = fresh('on')

// 2. הסרה והחזרה; מה שהמשתמש קבע נשאר
const plain = JSON.stringify(fresh('plain').layout)
o.back = JSON.stringify(mbPrint(structuredClone(book.layout), false)) === plain
const mine = fresh('plain')
mine.layout.body.pairGap = 7
mbPrint(mine.layout, true)
o.mine = pick(mine)
mbPrint(mine.layout, false)
o.mineOff = pick(mine)

// 3. חיבור שכבר מעומד לא משתנה במעבר הלוך וחזור
const old = fresh('plain')
app.prefs.mbLook = 'on'
M.switchTemplate(old, 'regular')
M.switchTemplate(old, 'mb')
o.old = pick(old)

// 4. העימוד
const text = pages => pages.map(p => p.textContent.replace(/\s+/g, '')).join('').length
const run = async (meta, content = doc) => {
  out.replaceChildren()
  const { pages, issues } = await layoutDocument(content, meta, measure, out)
  const box = e => e.getBoundingClientRect(),
    r = { under: [], names: [], gap: [], over: 0, issues: issues.length, pages: pages.length }
  for (const p of pages) {
    const frame = box(p.querySelector('.flow-frame'))
    for (const e of p.querySelectorAll('.flow-piece')) if (box(e).bottom > frame.bottom + 1.5) r.over++
    for (const t of p.querySelectorAll('.flow-notesbox .flow-titles')) {
      const c = getComputedStyle(t)
      r.names.push([t.textContent, Math.round(parseFloat(c.fontSize) * 0.75), c.borderTopWidth === '0px'])
    }
    const pair = p.querySelector('.flow-pair'),
      lanes = pair ? [...pair.children] : []
    if (lanes.length !== 2 || !lanes.every(l => l.querySelector('.ln'))) continue
    const [a, b] = lanes.map(box)
    r.gap.push(Math.round((Math.max(a.left, b.left) - Math.min(a.right, b.right)) * 0.2646 * 10) / 10)
    if (!p.querySelector('.flow-wide')) continue
    const last = lanes.map(l => box([...l.querySelectorAll('.ln')].at(-1)))
    r.under.push(Math.round((Math.abs(last[0].bottom - last[1].bottom) / Math.max(...last.map(l => l.height))) * 2) / 2)
  }
  const wide = [...out.querySelectorAll('.flow-notesbox > :not(.flow-pair)')].at(-1)
  // כל שורה אחרונה – של פסקה, של רצף ושל מה שנקטע בסוף העמוד – במרכז
  const ends = [...out.querySelectorAll('.ln')].filter(
    l =>
      (!l.closest('h1,h2,h3') && !['justify', 'auto'].includes(getComputedStyle(l).textAlignLast)) ||
      l.matches(':last-child:not(.run)')
  )
  r.last = [...new Set(ends.map(l => getComputedStyle(l).textAlignLast))].sort()
  r.gate = [...wide.querySelectorAll('.flow-lane')].length
  return [r, text(pages)]
}
const [now, a] = await run(book),
  [before, b] = await run(fresh('plain'))
o.now = now
o.before = before
o.more = a - b // רק השם של שער הציון נוסף

// 5. הרווח בין ביאור לביאור לפי ההגדרה, רק בביאורים שמתחילים בשורה חדשה
const short = S.nodes.doc.create(null, [
  para(T(20), note('s2', 25), T(9), note('s2', 30), T(9), note('s2', 25), note('s1', 90))
])
const lanesAt = async mm => {
  const m = fresh('on')
  m.layout.body.alignCols = false
  if (mm != null) m.layout.body.noteGap = mm
  await run(m, short)
  const tops = [...out.querySelectorAll('.flow-pair .flow-piece:not(.runin)')].map(
    e => e.querySelector('.ln').getBoundingClientRect().top
  )
  return tops.slice(1).map((y, i) => y - tops[i])
}
const least = await lanesAt(0)
o.gaps = []
for (const mm of [1, null, 5])
  o.gaps.push((await lanesAt(mm)).map((g, i) => Math.round((g - least[i]) * 0.2646 * 10) / 10))
await run(book)

// 6. בחירה במפריד לכל העימוד: השם של שער הציון נשאר
book.settings.toraniRule = 'none'
o.rule = (await run(book))[0].names
return o
