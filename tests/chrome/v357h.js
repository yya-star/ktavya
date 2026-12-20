// כותרת צד בעימוד הספר (משנה ברורה): בגובה השורה של הציון; בהגדרה "בראש הפסקה" – בראש הפסקה
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, switchTemplate } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const meta = newDocMeta('כותרת צד')
switchTemplate(meta, 'mb')
const side = meta.systems.find(s => s.role === 'side').id
const id = newId('n')
const note = S.nodes.note.create({ id, sys: side }, S.text('כותרת'))
const words = n => 'מילה ארוכה בסעיף '.repeat(n)
const doc = S.nodes.doc.create(null, [S.nodes.paragraph.create(null, [S.text(words(120)), note, S.text(words(40))])])
const m = document.createElement('div'),
  o = document.createElement('div')
m.style.cssText = 'position:absolute;left:-30000px'
o.style.cssText = 'position:absolute;left:-60000px;top:0'
document.body.append(m, o)
const lay = async () => {
  o.replaceChildren()
  const r = await layoutDocument(doc, meta, m, o)
  const pg = r.pages[0]
  const head = pg.querySelector(`.flow-margin [data-nid="${id}"]`)
  const anchor =
    pg.querySelector(`.flow-col [data-nid="${id}"], .flow-body [data-nid="${id}"]`) ||
    [...pg.querySelectorAll(`[data-nid="${id}"]`)].find(e => !e.closest('.flow-margin'))
  const para = anchor?.closest('.flow-piece, .flow-block, p')
  const top = e => Math.round(e.getClientRects()[0]?.top ?? e.getBoundingClientRect().top)
  return { head: head && top(head), anchor: anchor && top(anchor), para: para && top(para) }
}
const line = await lay()
meta.settings.sideHead = { ...(meta.settings.sideHead || {}), at: 'top' }
const atTop = await lay()
m.remove()
o.remove()
return {
  found: !!(line.head && line.anchor),
  lineNearAnchor: Math.abs(line.head - line.anchor) < 12,
  anchorDeep: line.anchor - line.para > 100,
  topNearPara: Math.abs(atTop.head - atTop.para) < 12
}
