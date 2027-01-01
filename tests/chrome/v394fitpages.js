// עיטורים בעמודים בכל מידה: שער מעוטר לא גולש מהדף, כותרת מעוטרת לא נשברת בהדפסה בזום אחר, הכיתוב של מפריד
// בגופן של החיבור, ומספר העמוד לא עומד על המסגרת
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { services } = await import('ky/src/ctx/services.js')
const { applyDecor } = await import('ky/src/commands/pagedecor.js')
const { BORDER } = await import('ky/src/doc/pagedecor.js')
const { HEADING_DECOS, newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { ornamentsOf } = await import('ky/src/shared/ornaments/registry.js')
const { captionPlace, cleanDivider } = await import('ky/src/shared/ornaments/dividerart.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { standardPrint } = await import('ky/src/ui/pages/standardprint.js')
const { addTab, makeTab } = await import('ky/src/io/fileops.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newId } = await import('ky/src/util.js')
const { undo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const P = (t, a = {}) => S.nodes.paragraph.create({ id: newId(), ...a }, S.text(t))
const open = async kids => {
  addTab(makeTab(S.nodes.doc.create(null, kids), applyNewDocLayout(newDocMeta('ספר'))))
  await w(700)
}

// ---------- שער מעוטר בדף רחב, מרובע ועם שוליים גדולים ----------
o.title = {}
const was = app.prefs.layoutEngine
for (const [name, page] of Object.entries({
  a4: {},
  margins: { top: 35, bottom: 35 },
  landscape: { w: 297, h: 210 },
  square: { w: 210, h: 210 }
}))
  for (const engine of ['lines', 'flow']) {
    app.prefs.layoutEngine = engine
    const meta = applyNewDocLayout(newDocMeta('ספר')),
      art = { frame: 'frame-scrolls', tail: 'tail-spray' },
      title = S.nodes.title_page.create({ id: newId(), look: 'plain', art }, [P('שם הספר', { align: 'center' })]),
      stage = document.createElement('div'),
      out = document.createElement('div')
    Object.assign(meta.layout.page, page)
    stage.style.cssText = out.style.cssText = 'position:absolute;left:-30000px'
    document.body.append(stage, out)
    await layoutDocument(S.nodes.doc.create(null, [title, P('ב')]), meta, stage, out, { reuse: {} })
    const section = out.querySelector('section.titlepage'),
      frame = section.closest('.page').querySelector('.flow-frame'),
      gap = frame.getBoundingClientRect().bottom - section.getBoundingClientRect().bottom
    o.title[name + ' ' + engine] = gap >= 0 && gap < 4
    stage.remove()
    out.remove()
  }
app.prefs.layoutEngine = was

// ---------- הדפסה בזום אחר ----------
await open(
  Object.keys(HEADING_DECOS).map(deco => S.nodes.heading.create({ id: newId(), level: 2, deco }, S.text('הלכות שבת')))
)
window.print = () => {}
o.lines = {}
for (const zoom of [0.9, 1.1, 1.33]) {
  services.ui.zoomTo(zoom)
  await w(900)
  await standardPrint()
  const root = document.querySelector('#print-root')
  root.style.cssText = 'display:block!important;position:absolute;left:0;top:0'
  o.lines[zoom] = [...root.querySelectorAll('h2')]
    .filter(h => {
      const r = document.createRange()
      r.selectNodeContents(h)
      const middles = [...r.getClientRects()].filter(q => q.height > 5).map(q => (q.top + q.bottom) / 2)
      return Math.max(...middles) - Math.min(...middles) > 14
    })
    .map(h => /deco-(\w+)/.exec(h.className)?.[1])
  root.style.cssText = ''
}
services.ui.zoomTo(1)

// ---------- הכיתוב של מפריד ----------
const D = (kind, caption) => S.nodes.divider.create({ id: newId(), kind, caption })
await open([P('טקסט'), D('medallion-pearls', 'סימן ב'), D('divider-crown', 'סימן ג')])
const text = getComputedStyle(docState.view.dom.querySelector('p')),
  caps = [...docState.view.dom.querySelectorAll('.dvo-cap')].map(c => getComputedStyle(c))
o.caption = {
  font: caps.every(c => c.fontFamily === text.fontFamily),
  size: caps.every(c => c.fontSize === text.fontSize)
}
const place = id => {
  const rec = ornamentsOf('divider').find(r => r.id === id)
  return captionPlace(rec, cleanDivider({ kind: id, caption: 'א' }))
}
o.motif = Object.fromEntries(
  ['divider-crown', 'divider-torah', 'divider-ring', 'divider-leaf'].map(id => [id, place(id)])
)

// ---------- מספר העמוד ומסגרת מעוטרת ----------
await open([P('טקסט')])
const page = () => {
  const { bottom, footerEdge, edgesOwn } = docState.meta.layout.page
  return [bottom, footerEdge, !!edgesOwn]
}
const border = { ...BORDER, style: 'frame-scrolls', width: 15, dist: { t: 16, r: 16, b: 16, l: 16 } }
o.border = [page()]
applyDecor('border', { ...border, style: 'double', width: 1 })
o.border.push(page())
applyDecor('border', border)
await w(700)
o.border.push(page())
const num = document.querySelector('.pw-foot .pw-num, .pw-num')?.getBoundingClientRect(),
  sheet = document.querySelector('.pw-sheet')?.getBoundingClientRect()
o.above = !!num && !!sheet && sheet.bottom - num.bottom > ((16 + 15) * 96) / 72
undo(docState.view.state, docState.view.dispatch)
o.border.push(page())
return o
