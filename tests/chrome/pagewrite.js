// תצוגת דפים בכתיבה – עימוד, עריכת ביאור במקום, ביטול, Esc, ביאור חדש, שם מערכת, מפריד, כותרת צד,
// ועימוד חוזר חלקי (מהעמוד שהשתנה עד ההתכנסות) שנותן בדיוק את מה שנותן עימוד מלא.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { toggleNote } = await import('ky/src/editor/notes.js')
const { undo } = await import('prosemirror-history')
const { TextSelection } = await import('prosemirror-state')
const N = schema.nodes,
  note = (s, t) => N.note.create({ id: newId('n'), sys: s }, schema.text(t))
const long =
  'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים שכתבו טעם נכון לדבר. '
let seed = 11
const rnd = n => {
  seed = (seed * 16807) % 2147483647
  return seed % n
}
const paras = [N.heading.create({ id: newId(), level: 1 }, schema.text('פרק ראשון'))]
for (let i = 0; i < 60; i++) {
  if (i % 17 == 9) paras.push(N.heading.create({ id: newId(), level: 2 }, schema.text('סימן ' + i)))
  const kids = [
    schema.text(long.repeat(1 + (i % 4))),
    note('s1', 'ביאור מספר ' + i + '. ' + long.repeat(i % 3)),
    schema.text(' המשך ' + long),
    note('s4', 'הערה ' + i)
  ]
  if (i % 5 == 0) kids.push(schema.text(' ועוד'), note('s3', 'מקור ' + i), note('s6', 'כותרת צד ' + i))
  paras.push(N.paragraph.create({ id: newId() }, kids))
  if (i == 30) paras.push(N.page_break.create({ id: newId() }))
}
addTab(makeTab(N.doc.create(null, paras), newDocMeta('בדיקה')))
app.ui.setView('split')
app.prefs.fitWriting = false // המרחקים נמדדים בגודל מלא; ההתאמה לרוחב נבדקת ב־v380b
await w(800)
const pw = app.pageWrite,
  out = {}
out.offBefore = pw.active
app.ui.writeLayout('pages')
await w(1200)
const sig = () => pw.pages.map(p => (p.brk ? p.brk.kind[0] + p.brk.pos : 'end') + '/n' + p.notes.length).join(' ')
const geo = () => {
  const r = pw.ratio(),
    g = pw.geom(),
    gaps = [...document.querySelectorAll('.pw-gap')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect().top)
  return gaps
    .slice(1)
    .map((y, i) => Math.abs((y - gaps[i]) / r - 26 - g.H) <= 1.5)
    .every(Boolean)
}
out.active = pw.active
out.pages = pw.pages.length
out.wrappers = document.querySelectorAll('.pw-w').length
out.exactPages = geo()
out.sides = document.querySelectorAll('.pw-margin .pw-side').length
out.heads = [...document.querySelectorAll('.pw-w')][0].querySelectorAll('.pw-sname').length > 0
out.firstPage = sig().split(' ').slice(0, 4)
// עימוד חלקי מול מלא אחרי עריכות אקראיות
const cmp = []
const v = app.view
for (let step = 0; step < 14; step++) {
  const size = v.state.doc.content.size,
    at = () => {
      let p = 5 + rnd(size - 10)
      const $p = v.state.doc.resolve(p)
      return $p.parent.inlineContent && $p.depth === 1 ? p : null
    }
  let p = null
  for (let t = 0; t < 50 && p == null; t++) p = at()
  const kind = step % 7
  if (kind === 0) v.dispatch(v.state.tr.insertText(long, p))
  else if (kind === 1) v.dispatch(v.state.tr.delete(p, Math.min(p + 60, v.state.doc.resolve(p).end())))
  else if (kind === 2) v.dispatch(v.state.tr.split(p))
  else if (kind === 3) v.dispatch(v.state.tr.insert(p, note('s2', 'ביאור חדש באמצע ' + long.repeat(rnd(3)))))
  else if (kind === 4) {
    const ns = []
    v.state.doc.descendants((n, pos) => {
      if (n.type.name === 'note') {
        ns.push(pos)
        return false
      }
    })
    const q = ns[rnd(ns.length)]
    v.dispatch(v.state.tr.insertText(long, q + 1))
  } else if (kind === 5) v.dispatch(v.state.tr.insertText('אבג', p))
  else {
    const ns = []
    v.state.doc.descendants((n, pos) => {
      if (n.type.name === 'note') {
        ns.push([pos, n.nodeSize])
        return false
      }
    })
    const q = ns[rnd(ns.length)]
    v.dispatch(v.state.tr.delete(q[0], q[0] + q[1]))
  }
  pw.paginate()
  const inc = sig(),
    info = pw.lastInfo
  pw.paginate(true)
  const fullSig = sig()
  cmp.push({ kind, partial: !info.full, same: inc === fullSig, exact: geo() })
}
out.cmp = cmp
out.allSame = cmp.every(c => c.same)
out.someReused = cmp.filter(c => c.partial).length >= 10
// עריכת ביאור במקום: לחיצה, הקלדה, ביטול, Esc
const row = document.querySelectorAll('.pw-w')[1].querySelector('.pw-row')
const r = row.querySelector('.pw-txt').getBoundingClientRect()
row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: r.left + 5, clientY: r.top + 5 }))
await w(200)
out.live = !!pw.live && document.activeElement.classList.contains('pw-ed')
const iv = pw.live.innerView
iv.dispatch(iv.state.tr.insertText('XYZ'))
await w(50)
let found = 0
v.state.doc.descendants(n => {
  if (n.type.name === 'note' && n.textContent.includes('XYZ')) found++
})
out.typedInDoc = found
undo(v.state, v.dispatch)
await w(50)
out.undoReachesNote = !iv.state.doc.textContent.includes('XYZ')
await w(500)
out.stillFocused = !!pw.live && document.activeElement.classList.contains('pw-ed')
iv.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
await w(150)
out.escBack = !pw.live && v.hasFocus()
// חצים: מהביאור הראשון בעמוד למעלה – לגוף; למטה – לביאור הבא
const r2 = document.querySelectorAll('.pw-w')[2].querySelectorAll('.pw-row')
r2[0].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 0, clientY: 0 }))
await w(100)
const first = pw.live.row.id
pw.live.innerView.dispatch(pw.live.innerView.state.tr.setSelection(TextSelection.atEnd(pw.live.innerView.state.doc)))
pw.live.innerView.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
await w(100)
out.arrowDownNext = !!pw.live && pw.live.row.id !== first
pw.live.innerView.dispatch(pw.live.innerView.state.tr.setSelection(TextSelection.atStart(pw.live.innerView.state.doc)))
pw.live.innerView.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
await w(100)
out.arrowUpBack = !!pw.live && pw.live.row.id === first
// ביאור חדש בקיצור המערכת נפתח בתחתית העמוד; Esc בלי טקסט מוחק אותו
closeNoteSafe = () => {
  if (pw.live) pw.live.innerView.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
}
closeNoteSafe()
await w(100)
const countNotes = () => {
  let c = 0
  v.state.doc.descendants(n => {
    if (n.type.name === 'note') {
      c++
      return false
    }
  })
  return c
}
const before = countNotes()
v.focus()
v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(40))))
toggleNote('s2')()
await w(500)
out.newNoteInPage = !!pw.live && pw.live.node.attrs.sys === 's2' && !!pw.live.row.el.closest('.pw-w')
closeNoteSafe()
await w(150)
out.emptyNewRemoved = countNotes() === before
// שם מערכת, מפריד, הסתרת כותרות
pw.renameSystem('s1', 'רש"י')
const renamed = () =>
  [...document.querySelectorAll('.pw-sys[data-sys="s1"] .pw-sname')].every(x => x.textContent === 'רש"י') &&
  app.meta.systems.find(s => s.id === 's1').name === 'רש"י'
for (let i = 0; i < 40 && !renamed(); i++) await w(100)
await w(400)
out.renamed = renamed()
undo(v.state, v.dispatch)
await w(400)
out.renameUndone = app.meta.systems.find(s => s.id === 's1').name !== 'רש"י'
pw.setSep('orn')
await w(400)
out.sep = document.querySelector('.pw-sep').dataset.k
// כותרת צד בלחיצה בשוליים
const sidesBefore = document.querySelectorAll('.pw-margin .pw-side').length
pw.addSide(200)
await w(500)
out.sideAdded = !!pw.live && !!pw.live.row.el.closest('.pw-margin')
if (pw.live) pw.live.innerView.dispatch(pw.live.innerView.state.tr.insertText('כותרת חדשה'))
closeNoteSafe()
await w(600)
out.sideCount = document.querySelectorAll('.pw-margin .pw-side').length - sidesBefore
// מעבר לתצוגה רציפה ובחזרה
app.ui.writeLayout('flow')
await w(300)
out.flow = {
  wrappers: document.querySelectorAll('.pw-w').length,
  cls: document.querySelector('.paper').classList.contains('pw-on')
}
// חלונית העימוד בלחיצה
app.ui.setView('split')
const h = document.querySelector('.pages-handle')
h.click()
await w(200)
out.handleClosed = app.prefs.view
h.click()
await w(200)
out.handleOpened = app.prefs.view
app.ui.writeLayout('pages')
await w(800)
out.backOn = document.querySelectorAll('.pw-w').length > 2
return out
