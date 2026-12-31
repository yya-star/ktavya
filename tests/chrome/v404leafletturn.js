// עלון: חלוקת הטקסט בין המסגרות לא תלויה בזום של התצוגה, ומסגרת מסובבת מציגה את כל מה שנכנס בה
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { newLeaflet } = await import('ky/src/leaflet/model.js')
const o = {}
const w = ms => new Promise(r => setTimeout(r, ms))
const P = text => S.nodes.paragraph.create({ id: newId() }, S.text(text))
const M = story => S.nodes.page_break.create({ id: newId(), story, name: story })
const line = 'שורה לדוגמה שממשיכה בין המסגרות ונחתכת בגבול של שורה. '
const { meta } = newLeaflet('blank', 'עלון')
const frame = (id, story, seq, x, y, width, h, more = {}) => ({
  ...{ id, type: 'text', page: 0, x, y, w: width, h, rot: 0, z: 1 },
  ...{ story, seq, cols: 1, gap: 4, pad: 0, valign: 'top', ...more }
})
meta.leaflet.frames = [
  frame('a', 'main', 0, 15, 15, 85, 60, { cols: 2 }),
  frame('b', 'main', 1, 110, 15, 85, 60),
  frame('t', 'turned', 0, 55, 160, 100, 34, { valign: 'middle' })
]
const doc = S.nodes.doc.createChecked(null, [
  M('main'),
  ...Array.from({ length: 6 }, () => P(line.repeat(3))),
  M('turned'),
  P('פסקה ראשונה'),
  P('פסקה אחרונה')
])
app.file.addTab(app.file.makeTab(doc, meta))
await w(800)
const L = app.leaflet
const poured = id => [...L.frameEl(id).querySelectorAll('.flow-piece')].map(x => x.textContent).join('|')
const state = () => JSON.stringify([poured('a'), poured('b'), L.overflowList().map(x => x.id)])

const full = state()
o.flows = [poured('a').length > 0, poured('b').length > 0]
o.zoom = [0.5, 0.8, 1.3, 2].map(z => (L.setZoom(z), state() === full))
o.scale = L.canvas.style.transform
L.setZoom(1)

const pad = () => Math.round(parseFloat(L.frameEl('t').querySelector('.ly-host').style.paddingTop))
const level = pad()
o.turned = [-8, 8, 45, 90, 180].map(rot => {
  L.commit(() => void (L.frame('t').rot = rot))
  L.render()
  return [rot, poured('t'), L.overflowList().some(x => x.id === 't'), pad() === level]
})
o.stillTurned = /rotate\(180deg\)/.test(L.frameEl('t').style.transform)
return o
