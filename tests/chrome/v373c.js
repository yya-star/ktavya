// יישור טורים: פסקה שבשורה הראשונה שלה סימן ביאור מוגבה (בולט מעל השורה) לא מקבלת ריווח לפניה –
// אחרי היישור שני הטורים מתחילים באותו גובה
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { alignColumns } = await import('ky/src/ui/pages/colalign.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const run = async reps => {
  const meta = PL.applyNewDocLayout(M.newDocMeta('טורים'))
  meta.layout.body.columns = 2
  meta.settings.printLayout = true
  const sys = meta.systems.find(s => s.role === 'main') || meta.systems[0]
  // ציון בסוגריים בגודל השורה (לא מוגבה) – כמו במערכת רש"י
  Object.assign(sys, { markFmt: 'paren-heb', labelFmt: 'paren-heb', raise: false, markSize: 0.8, lead: 'words' })
  const note = S.nodes.note.create({ id: newId(), sys: sys.id }, S.text('ביאור'))
  // ועוד סימן מוגבה של מערכת שנייה באותה שורה – הוא בולט מעל השורה
  const other = meta.systems.find(s => s !== sys)
  other.raise = true
  const mark = S.nodes.note.create({ id: newId(), sys: other.id }, S.text('תוספת'))
  const para = S.nodes.paragraph.create({ id: newId() }, [
    S.text('תניא'),
    note,
    S.text(' כוותיה'),
    mark,
    S.text(' ' + long.repeat(reps) + 'סוף.')
  ])
  F.addTab(
    F.makeTab(S.nodes.doc.create(null, [para, S.nodes.paragraph.create({ id: newId() }, S.text(long.repeat(2)))]), meta)
  )
  app.ui.setView('write')
  app.ui.writeLayout('flow')
  await w(300)
  app.ui.writeLayout('pages')
  await w(2000)
  const tops = () => {
    const pm = app.view.dom.getBoundingClientRect()
    const mid = (pm.left + pm.right) / 2
    const rs = []
    for (const e of app.view.dom.querySelectorAll('[data-bid]')) {
      const r = document.createRange()
      r.selectNodeContents(e)
      rs.push(...[...r.getClientRects()].filter(x => x.width > 20 && x.height > 5))
    }
    const top = a => Math.round(Math.min(...a.map(x => x.top)))
    return [top(rs.filter(x => x.left > mid)), top(rs.filter(x => x.right < mid))]
  }
  await alignColumns()
  await w(400)
  const t = tops()
  return Math.abs(t[0] - t[1]) <= 1
}
const results = []
for (const reps of [5, 6, 7, 8, 9, 10]) results.push(await run(reps))
return { sameTopAfterAlign: results }
