// העברת הערות לסוג אחר, ופסקאות בסגנון שהופכות לכותרות צד: מה עובר, מה נשאר, הסדר, טווח מסומן וביטול בצעד אחד
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const C = await import('ky/src/editor/notes/convert.js')
const { runCommand } = await import('ky/src/commands.js')
const { undo } = await import('prosemirror-history')
const wait = (ms = 300) => new Promise(r => setTimeout(r, ms))
const q = s => document.querySelector(s)
const o = {}
await app.file.newDoc('mb')
await wait(500)
const { meta } = docState,
  systems = meta.systems.filter(s => !s.nestedOnly && !s.spare)
const foots = systems.filter(s => s.role !== 'side' && s.role !== 'review').map(s => s.id),
  side = systems.find(s => s.role === 'side').id
const note = (sys, ...c) =>
  S.nodes.note.create(
    { id: 'n' + Math.random(), sys },
    c.map(x => (x.type ? x : S.text(x)))
  )
const p = (...c) =>
  S.nodes.paragraph.create(
    null,
    c.map(x => (x.type ? x : S.text(x)))
  )
const h = (level, ...c) =>
  S.nodes.heading.create(
    { level },
    c.map(x => (x.type ? x : S.text(x)))
  )
const fill = nodes => {
  const v = docState.view
  v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, nodes))
}
const show = () => {
  const out = []
  docState.view.state.doc.forEach(n => {
    let t = ''
    n.forEach(
      c =>
        (t +=
          c.type.name === 'note'
            ? `{${c.attrs.sys === side ? 'צד' : foots.indexOf(c.attrs.sys)}:${c.textContent}}`
            : c.text)
    )
    out.push(t)
  })
  return out
}
const [a, b] = foots
fill([
  p('ראשון', note(a, 'אחת')),
  p('שני', note(a, 'שתים', note(b, 'פנימי')), ' סוף', note(b, 'אחרת')),
  p('שלישי', note(a, 'שלש'))
])
const before = JSON.stringify(show())
const count = (to, scope) => {
  const r = C.notesOfType(docState.view.state.doc, a, to, scope)
  return [r.found.length, r.skipped]
}
o.count = {
  other: count(b),
  side: count(side),
  same: count(a),
  range: count(b, { from: 0, to: docState.view.state.doc.child(0).nodeSize })
}
o.moved = C.changeNoteType(a, b)
o.afterMove = show()
undo(docState.view.state, docState.view.dispatch)
o.moveUndone = JSON.stringify(show()) === before

// שתי כותרות רצופות לאותה פסקה; כותרת עם הערה, וכותרת בסוף בלי פסקה אחריה – נשארות
fill([
  h(3, 'כותרת א'),
  h(3, 'כותרת ב'),
  p('גוף ראשון'),
  h(3, 'עם הערה', note(a, 'הערה')),
  p('גוף שני'),
  h(3, 'כותרת ג'),
  p('גוף שלישי'),
  h(3, 'בסוף')
])
const start = JSON.stringify(show())
const s = C.sideSources(docState.view.state.doc, 'h:3')
o.sources = [s.found.length, s.skipped]
o.sided = C.styleToSide('h:3')
o.afterSide = show()
undo(docState.view.state, docState.view.dispatch)
o.sideUndone = JSON.stringify(show()) === start

// החלונות
runCommand('style_to_side')
await wait(500)
o.sideDialog = [q('.dlg h2').textContent, q('.dlg select').options.length, !q('.dlg .pri').disabled]
q('.dlg-x').click()
await wait()
runCommand('transfer')
await wait(500)
o.moveDialog = [q('.dlg h2').textContent, q('.dlg [role=status]').textContent.trim(), !q('.dlg .pri').disabled]
q('.dlg .pri').click()
await wait()
o.byDialog = show()[3]
return o
