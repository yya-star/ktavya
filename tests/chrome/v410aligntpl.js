// "יישור טורים" בלחיצה חל גם על התבנית שלפיה מדפיסים: הערות בשני טורים בעימוד בסיסי ובתבנית תורנית, ובתבנית בלי
// טורים – הודעה. בלי לחיצה – רק שינויים קטנים ברווחים
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { alignColumns } = await import('ky/src/ui/pages/colalign.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const div = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const host = div('position:absolute;left:-30000px;top:0'),
  out = div('position:absolute;left:0;top:0')
Object.assign(app.prefs, { layoutEngine: 'lines', linesSides: 'on' })
// חמש הערות של שורה אחת: שלוש בטור אחד ושתיים בשני
const open = async (sys, change) => {
  const meta = M.newDocMeta('טורים')
  change(meta)
  const note = () => S.nodes.note.create({ id: newId(), sys }, S.text('הערה קצרה'))
  const kids = Array.from({ length: 5 }, () =>
    S.nodes.paragraph.create({ id: newId() }, [S.text(long), ...(sys ? [note()] : [])])
  )
  F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
  await w(800)
}
// ההפרש בין הטורים של ההערות בעמוד הראשון, בגובהי שורה
const off = async () => {
  const { pages } = await layoutDocument(app.view.state.doc, app.meta, host, out, { reuse: {} })
  const cols = [...pages[0].querySelectorAll('.flow-ncols > *')].map(c => [...c.querySelectorAll('.ln')].at(-1))
  if (cols.length < 2 || cols.some(l => !l)) return 'אין טורים'
  const ends = cols.map(l => l.getBoundingClientRect())
  return +(Math.abs(ends[0].bottom - ends[1].bottom) / ends[0].height).toFixed(1)
}
const click = async () => {
  document.querySelectorAll('.toast').forEach(t => t.remove())
  const done = await alignColumns()
  await w(200)
  return { done, said: [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' ') }
}
const o = {}
await open('s4', meta => {
  PL.applyNewDocLayout(meta)
  Object.assign(meta.settings, { printLayout: true, plPaginate: 'basic' })
})
o.basicBefore = await off()
o.basicClick = await click()
o.basicAfter = await off()
await open('s3', meta => {
  M.switchTemplate(meta, 'friedman')
  meta.settings.printLayout = false
  meta.layout.sections.forEach(s => (s.runIn = false))
})
o.tplBefore = await off()
o.tplClick = await click()
o.tplAfter = await off()
await open(null, meta => {
  M.switchTemplate(meta, 'mb')
  meta.settings.printLayout = false
})
o.none = await click()
o.noneKept = !app.meta.settings.colsFull
host.remove()
out.remove()
return o
