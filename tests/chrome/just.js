const v = __ky.view,
  S = __ky.schema
const w = 'ויש לומר שהמחבר כותב במחברת קטע לדוגמה ובו כמה מילים ארוכות וקצרות כדי לבדוק את היישור'
const txt = (w + ' ').repeat(3)
const para = S.nodes.paragraph.create(null, [S.text(txt), S.nodes.hard_break.create(), S.text(txt)])
const doc = S.nodes.doc.create(null, [para])
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, doc.content))
await new Promise(r => setTimeout(r, 500))
const p = document.querySelector('.ky-doc p')
function lines(el) {
  const r = document.createRange()
  r.selectNodeContents(el)
  const rs = [...r.getClientRects()].filter(x => x.width > 0)
  const m = new Map()
  for (const x of rs) {
    const k = Math.round(x.top / 4)
    const o = m.get(k) || { l: 1e9, r: -1e9 }
    o.l = Math.min(o.l, x.left)
    o.r = Math.max(o.r, x.right)
    m.set(k, o)
  }
  return [...m.values()].map(o => [Math.round(o.l), Math.round(o.r)])
}
const out = {
  editor: lines(p),
  style:
    getComputedStyle(p).textAlign +
    ' ' +
    getComputedStyle(p).textAlignLast +
    ' ws:' +
    getComputedStyle(p).wordSpacing +
    ' ls:' +
    getComputedStyle(p).letterSpacing
}
return out
