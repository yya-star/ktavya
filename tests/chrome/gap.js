const v = __ky.view,
  S = __ky.schema
const w = 'ויש לומר שהמחבר כותב במחברת קטע לדוגמה ובו כמה מילים ארוכות וקצרות כדי לבדוק את היישור'
const txt = (w + ' ').repeat(3)
const note = S.nodes.note.create({ id: 'nX', sys: 's1' }, S.text('תוכן הביאור'))
const para = S.nodes.paragraph.create({ lineHeight: null }, [S.text(txt.slice(0, 190)), note, S.text(txt + txt)])
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, S.nodes.doc.create(null, [para]).content))
await new Promise(r => setTimeout(r, 300))
const { openNoteById } = await import('ky/src/editor/notes.js')
openNoteById('nX')
await new Promise(r => setTimeout(r, 800))
const p = document.querySelector('.ky-doc p')
function lines(el) {
  const r = document.createRange()
  r.selectNodeContents(el)
  const rs = [...r.getClientRects()].filter(x => x.width > 2 && x.height > 5)
  const m = new Map()
  for (const x of rs) {
    if (x.height > 60) continue
    const k = Math.round((x.top + x.bottom) / 2 / 6)
    const o = m.get(k) || { l: 1e9, r: -1e9, t: x.top }
    o.l = Math.min(o.l, x.left)
    o.r = Math.max(o.r, x.right)
    m.set(k, o)
  }
  return [...m.values()].map(o => [Math.round(o.t), Math.round(o.l), Math.round(o.r)])
}
const g = document.querySelector('.writing-gap')
return {
  lines: lines(p),
  gap: g && [g.getBoundingClientRect().top, g.getBoundingClientRect().height],
  box: !!document.querySelector('.flow-note-editor')
}
