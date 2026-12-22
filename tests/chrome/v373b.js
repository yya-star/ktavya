// יישור טורים בעימוד הספר: פסקה אחת במספר שורות אי־זוגי בשני טורים – בעימוד הבסיסי ובמשנה ברורה סוף הטורים
// באותו גובה – בהדפסה וביישור בלחיצה, לא בעדכון החלונית בזמן הכתיבה; מספר העמודים לא משתנה; "למפתחים" › כבוי, או כיבוי בתבנית (layout.body.alignCols) – כמו קודם
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const spreads = () =>
  [...document.querySelectorAll('.pages-wrap .flow-run.flow-cols, .pages-wrap .flow-bodybox.flow-cols')].map(flow => {
    const fr = flow.getBoundingClientRect(),
      mid = (fr.left + fr.right) / 2
    const rs = []
    for (const e of flow.querySelectorAll('.flow-piece')) {
      const g = document.createRange()
      g.selectNodeContents(e)
      rs.push(...[...g.getClientRects()].filter(x => x.width > 3 && x.height > 3))
    }
    const bot = a => Math.max(...a.map(x => x.bottom))
    return Math.abs(bot(rs.filter(x => x.left > mid)) - bot(rs.filter(x => x.right < mid))) / (app.pv.state.zoom || 1)
  })
const open = async (reps, tpl, on, alignCols) => {
  app.prefs.bookColAlign = on
  const meta = PL.applyNewDocLayout(M.newDocMeta('טורים'))
  meta.settings.printLayout = true
  if (tpl) {
    meta.settings.plPaginate = 'template'
    meta.layout.template = tpl
  } else meta.settings.plPaginate = 'basic'
  meta.layout.body.columns = 2
  if (alignCols != null) meta.layout.body.alignCols = alignCols
  F.addTab(
    F.makeTab(
      S.nodes.doc.create(null, [
        S.nodes.paragraph.create({ id: newId() }, S.text(long.repeat(4) + 'ועוד מילה '.repeat(reps)))
      ]),
      meta
    )
  )
  app.ui.setView('split')
  await w(500)
  await app.pv.run(true)
  await w(300)
  // עדכון החלונית בזמן הכתיבה – בלי יישור; היישור – בהדפסה ובלחיצה על "יישור טורים"
  const typing = Math.round(Math.max(0, ...spreads()))
  await app.pv.run(true, true)
  await w(300)
  return { s: Math.round(Math.max(0, ...spreads())), typing, pages: app.pv.state.result?.pages.length }
}
const o = {}
for (const tpl of ['', 'mb']) {
  // אורך שבו בלי יישור הטורים לא שווים (מספר שורות אי־זוגי)
  let reps = 0,
    off
  for (; reps < 30; reps++) if ((off = await open(reps, tpl, false)).s > 10) break
  const on = await open(reps, tpl, true)
  const pp = document.querySelector('.pages-wrap .flow-cols .flow-piece p')
  const tplOff = await open(reps, tpl, true, false)
  o[tpl || 'basic'] = {
    unevenBefore: off.s > 10,
    aligned: on.s <= 1,
    samePages: on.pages === off.pages,
    tplOffAsBefore: tplOff.s === off.s,
    notWhileTyping: on.typing === off.s
  }
}
app.prefs.bookColAlign = true
return o
