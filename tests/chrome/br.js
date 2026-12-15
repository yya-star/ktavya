const v = __ky.view,
  S = __ky.schema
const note = S.nodes.note.create({ id: 'nB', sys: 's1' }, S.text('ביאור (עם סוגר) כאן'))
const p1 = S.nodes.paragraph.create(null, [
  S.text('סעיף א. טקסט (תוכן בסוגריים) ועוד [מקור א, ב] וסוף'),
  note,
  S.text(' המשך (שני)')
])
const p2 = S.nodes.paragraph.create(null, [S.text('סעיף ב. עוד טקסט (ו(מקונן) כאן)')])
const p3 = S.nodes.paragraph.create(null, [S.text('פסקה רגילה שמזכירה סעיף באמצע')])
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, S.nodes.doc.create(null, [p1, p2, p3]).content))
const { TextScanner } = await import('ky/src/editor/textops.js')
const r1 = TextScanner.bracketRanges(v.state.doc, { kinds: ['round', 'square'], what: 'all', notes: true })
v.dispatch(TextScanner.applyMarks(v.state.tr, r1.ranges, TextScanner.marksFor({ pct: 80, charStyle: 'source' })))
const scaled = []
v.state.doc.descendants(n => {
  if (n.isText && n.marks.some(m => m.type.name === 'scale')) scaled.push(n.text)
  return true
})
const r2 = TextScanner.applyStyleToMatches(v.state, {
  query: 'סעיף',
  style: { kind: 'para', id: 'seif' },
  word: true,
  atStart: true
})
v.dispatch(r2.tr)
const styles = []
v.state.doc.forEach(n => styles.push(n.attrs.style))
// ui
__ky.ui.stylesPane('find')
await new Promise(r => setTimeout(r, 400))
const pane = [...document.querySelectorAll('.outline .sp-row')]
  .map(x => x.textContent + ' | ' + x.title)
  .slice(0, 4) /* חלונית חדשה – שם + תיאור בחלונית המעבר */
__ky.ui.brackets()
await new Promise(r => setTimeout(r, 200))
const dlg = document.querySelector('.brackets-dlg .hint[role=status]')?.textContent
// undo
__ky.view.dispatch && 0
const html = document.querySelector('.ky-doc p').innerHTML.includes('data-scale')
return { count: r1.count, scaled, n2: r2.n, styles, pane, dlg, html }
