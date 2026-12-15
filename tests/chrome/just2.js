const v = __ky.view,
  S = __ky.schema
const w = 'ויש לומר שהמחבר כותב במחברת קטע לדוגמה ובו כמה מילים ארוכות וקצרות כדי לבדוק את היישור'
const txt = (w + ' ').repeat(3)
const mk = lh => S.nodes.paragraph.create({ lineHeight: lh }, [S.text(txt), S.nodes.hard_break.create(), S.text(txt)])
const doc = S.nodes.doc.create(null, [mk(null), mk(1.2)])
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, doc.content))
__ky.ui.setView('split')
await new Promise(r => setTimeout(r, 4000))
// המיקומים בפיקסלים תלויים בזום – זום ידני קבוע (ברירת המחדל עוקבת אחרי רוחב החלונית)
__ky.pv.setZoom(0.6)
await new Promise(r => setTimeout(r, 300))
function lines(el) {
  const r = document.createRange()
  r.selectNodeContents(el)
  const rs = [...r.getClientRects()].filter(x => x.width > 0)
  const m = new Map()
  for (const x of rs) {
    const k = Math.round((x.top + x.bottom) / 2 / 6)
    const o = m.get(k) || { l: 1e9, r: -1e9 }
    o.l = Math.min(o.l, x.left)
    o.r = Math.max(o.r, x.right)
    m.set(k, o)
  }
  return [...m.values()].map(o => [Math.round(o.l), Math.round(o.r)])
}
const ed = [...document.querySelectorAll('.ky-doc p')].slice(0, 2).map(lines)
const pg = [...document.querySelectorAll('.pages-pane article .flow-piece')].map(x => [
  x.dataset.from,
  x.dataset.to,
  lines(x.firstElementChild),
  x.firstElementChild.style.textAlignLast
])
return { ed, pg }
