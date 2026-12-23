// כללי עימוד לפי כוונה (doc/pagerules.js): כותרת שמתחילה בעמוד אי־זוגי (עם עמוד ריק כשצריך) ו"לפחות N שורות אחריה" –
// בדפי הכתיבה בפריסת הדפסה ובעימוד הספר; ופסקה "מתחילה בעמוד חדש" בפריסת הדפסה.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
app.prefs.newDocLayout = 'print'
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const PR = await import('ky/src/doc/pagerules.js')
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const p = (t, a = {}) => S.nodes.paragraph.create({ id: newId(), ...a }, S.text(t)),
  h = (t, l, id) => S.nodes.heading.create({ id: id || newId(), level: l }, S.text(t))
const o = {}
const open = async (kids, setup) => {
  const meta = PL.applyNewDocLayout(M.newDocMeta('כללי עימוד'))
  setup?.(meta)
  F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
  app.ui.setView('write')
  app.ui.writeLayout('pages')
  await w(2500)
  return app.pageWrite
}
// הדף שבו מתחיל הבלוק עם המזהה id (לפי גבולות העמודים)
const pageOf = (pw, id) => {
  let pos = null
  app.view.state.doc.forEach((n, q) => {
    if (n.attrs.id === id) pos = q
  })
  let k = 0
  for (const pg of pw.pages) {
    if (pg.brk && pg.brk.pos <= pos) k++
    else break
  }
  return k
}
// 1. כותרת 1 בעמוד אי־זוגי: פרק א (עמ' 1), טקסט של עמוד וקצת, פרק ב – צריך עמ' 3 (עמ' 2 ריק אחרי ההמשך)
let pw = await open([h('פרק א', 1, 'ha'), p(long.repeat(12)), h('פרק ב', 1, 'hb'), p(long.repeat(3))], m => {
  m.styles.heading[1].startOn = 'odd'
})
const kb = pageOf(pw, 'hb')
o.oddStart = PR.pageIsOdd(app.meta, kb)
o.blank = pw.pages.some(pg => pg.brk?.blank)
// 2. "מתחילה בעמוד חדש" על פסקה
pw = await open([p(long), p(long, { breakBefore: 'page', id: 'pb' }), p(long)])
o.breakBefore = pageOf(pw, 'pb') === 1
// 3. לפחות N שורות אחרי כותרת: מחפשים מילוי שבו הכותרת נשארת בתחתית עם שורה–שתיים אחריה, ואז keepLines=4
let found = null
const kids3 = reps => [p(long.repeat(reps)), h('סימן', 2, 'hk'), p(long.repeat(8), { id: 'after' })]
for (let reps = 28; reps < 45 && !found; reps++) {
  pw = await open(kids3(reps))
  const k = pageOf(pw, 'hk'),
    brk = pw.pages[k]?.brk
  let pos = null
  app.view.state.doc.forEach((n, q) => {
    if (n.attrs.id === 'after') pos = q
  })
  // הכותרת והתחלת הפסקה שאחריה באותו עמוד, והפסקה נחתכת אחרי מעט טקסט (שתיים–שלוש שורות)
  if (brk?.kind === 'inline' && brk.pos > pos && app.view.state.doc.textBetween(pos, brk.pos).length < long.length * 3)
    found = { reps, k }
}
o.setupFound = !!found
if (found) {
  pw = await open(kids3(found.reps), m => {
    m.styles.heading[2].keepLines = 4
  })
  o.keepMoved = pageOf(pw, 'hk') === found.k + 1
}
// 4. עימוד הספר: כותרת 1 עם startOn='odd' בעמוד אי־זוגי
const { layoutDocument } = await import('ky/src/layout/engine/api.js')
const meta = M.newDocMeta('ספר')
meta.settings.printLayout = false
meta.styles.heading[1].startOn = 'odd'
const doc = S.nodes.doc.create(null, [h('פרק א', 1), p(long.repeat(10)), h('פרק ב', 1), p(long)])
const d = document.createElement('div')
document.body.append(d)
const r = await layoutDocument(doc, meta, app.pv.measureRoot, d, {})
const at = r.pages.findIndex(pg => pg.textContent.includes('פרק ב'))
o.bookOdd = at > 0 && PR.pageIsOdd(meta, at)
d.remove()
o.errors = app.errors.length
return o
