// חלונית העימוד בזמן הכתיבה: פסקה ששורה שלה נחתכה בסוף עמוד (layout/lines/partline.js) לא מונעת מהעמודים שאחריה להישאר,
// והעימוד אחרי עריכה זהה לעימוד מאפס. עימוד אחד ארוך לא מאריך את ההמתנה לעימוד שאחריו
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const host = () => {
  const e = document.createElement('div')
  e.style.cssText = 'position:absolute;left:-30000px;top:0'
  document.body.append(e)
  return e
}
const measure = host(),
  out = host()
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
await wait(300)
let seed = 3,
  ids = 0
const rnd = n => (seed = (seed * 16807) % 2147483647) % n
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const T = n => S.text(Array.from({ length: n }, () => voc[rnd(voc.length)]).join(' ') + ' ')
const note = (sys, n) => S.nodes.note.create({ id: 'n' + ++ids, sys }, T(n))
// גוף קצר, ביאורים ארוכים ועמוד קטן: כך הרבה שורות נחתכות
const para = long =>
  S.nodes.paragraph.create(
    { id: 'p' + ++ids },
    Array.from({ length: long ? 12 : 3 }, (_, i) => [T(2 + rnd(12)), note(i % 2 ? 's2' : 's1', 2 + rnd(400))]).flat()
  )
const metas = ['mb', 'regular'].map(tpl => {
  const m = newDocMeta('ד')
  m.layout = templateLayout(tpl, m.systems)
  Object.assign(m.layout.page, { w: 120, h: 170, inner: 12, outer: 12, top: 12, bottom: 12 })
  return m
})
const was = { ...app.prefs }
app.prefs.layoutEngine = 'lines'
const lay = (kids, opts, m = metas[0]) => layoutDocument(S.nodes.doc.create(null, kids), m, measure, out, opts)
const plain = p => p.outerHTML.replace(/line-\d+/g, 'line')
const edits = [
  (k, i) => (k[i] = k[i].copy(k[i].content.append(para().content))),
  (k, i) => (k[i] = k[i].copy(k[i].content.addToEnd(T(1)))),
  (k, i) => k.splice(i, 1),
  (k, i) => k.splice(i, 0, para(true)),
  (k, i) => (k[i] = k[i].copy(k[i].content.cut(0, 30)))
]
const o = { cut: 0, twice: 0, bad: [], met: 0 }
for (let round = 0; round < 4; round++) {
  const kids = Array.from({ length: 16 }, (_, i) => para(i % 7 === 3)),
    reuse = {},
    page = metas[round % 2]
  await lay(kids, { reuse }, page)
  for (let t = 0; t < 15; t++) {
    edits[t % edits.length](kids, rnd(kids.length))
    const again = await lay(kids, { reuse }, page),
      full = await lay(kids, {}, page),
      want = full.pages.map(plain),
      got = again.pages.map(plain)
    if (got.length !== want.length || got.some((x, i) => x !== want[i])) o.bad.push([round, t])
    const cuts = reuse.lines.last.items.filter(x => x.whole)
    o.cut += cuts.length
    o.twice += cuts.filter(x => x.lines.length > x.whole.lines.length + 1).length
    if (again.timing.converged != null) o.met++
  }
  // אותו חיבור בדיוק: כל העמודים נשארים
  const same = await lay(kids, { reuse }, page)
  if (same.timing.reused !== same.pages.length) o.bad.push([round, 'same'])
}
o.cut = o.cut > 100
o.twice = o.twice > 10
o.met = o.met > 5

// אות אחת באמצע חיבור ארוך: רק העמודים הסמוכים מחולקים שוב
const kids = Array.from({ length: 40 }, (_, i) => para(i % 7 === 3)),
  reuse = {}
await lay(kids, { reuse })
kids[20] = kids[20].copy(kids[20].content.addToStart(S.text('א')))
const r = await lay(kids, { reuse })
o.near = r.timing.reused > 40 && r.timing.converged != null && r.timing.converged - r.timing.reused < 25
o.hasCuts = reuse.lines.last.items.some(x => x.whole)

// בחלונית: אחרי עימוד שנמשך יותר מחצי שנייה, ההקלדה הבאה בחיבור גדול לא מחכה חמש שניות
Object.assign(app.prefs, { paneRefresh: 'auto', paneScope: 'visibleBig' })
F.addTab(F.makeTab(S.nodes.doc.create(null, kids), metas[0]))
app.ui.setView('split')
const { state } = app.pv
const settle = async () => {
  await wait(900)
  while (state.running) await wait(20)
}
await settle()
state.quick = false
state.total = 400
const before = state.result
app.view.dispatch(app.view.state.tr.insertText('ב', 3))
await settle()
o.soon = state.result !== before
Object.assign(app.prefs, was)
measure.remove()
out.remove()
return o
