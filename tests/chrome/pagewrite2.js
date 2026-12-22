// ביאור ארוך בתצוגת דפים ממשיך לעמוד הבא; עריכה בחלק ההמשך; עימוד חלקי זהה למלא
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const N = schema.nodes,
  note = (s, t) => N.note.create({ id: newId('n'), sys: s }, schema.text(t))
const long =
  'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים שכתבו טעם נכון לדבר. '
const paras = []
for (let i = 0; i < 24; i++) {
  const kids = [
    schema.text(long.repeat(2)),
    note('s1', i % 5 == 2 ? 'ביאור ארוך מאוד ' + i + '. ' + long.repeat(14 + i * 2) : 'ביאור ' + i + '. ' + long),
    schema.text(' המשך ' + long),
    note('s4', 'הערה ' + i)
  ]
  paras.push(N.paragraph.create({ id: newId() }, kids))
}
addTab(makeTab(N.doc.create(null, paras), newDocMeta('בדיקה')))
app.ui.setView('write')
await w(500)
app.ui.writeLayout('pages')
await w(1500)
const pw = app.pageWrite,
  out = {}
const shape = () =>
  pw.pages
    .map(p => p.notes.map(x => (x.from || x.count != null ? '@' + (x.from || 0) + '+' + x.count : '.')).join(''))
    .join(' ')
const geo = () => {
  const r = pw.ratio(),
    g = pw.geom(),
    gaps = [...document.querySelectorAll('.pw-gap')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect().top)
  return gaps
    .slice(1)
    .map((y, i) => Math.abs((y - gaps[i]) / r - 26 - g.H) <= 1.5)
    .every(Boolean)
}
out.shape = shape()
out.clips = document.querySelectorAll('.pw-clip').length
out.exact = geo()
out.carries = pw.pages.filter(p => p.carryOut).length
// לחיצה על חלק ההמשך: העורך עובר לשם
const cont = document.querySelector('.pw-clip.pw-cont')
const r = cont.getBoundingClientRect()
cont.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + 10 }))
await w(200)
out.liveInCont =
  !!pw.live && pw.live.row.el.parentElement === cont && document.activeElement.classList.contains('pw-ed')
const iv = pw.live.innerView
const sel0 = iv.state.selection.head
iv.dispatch(iv.state.tr.insertText('QQ'))
await w(50)
out.typedAt = sel0 > 200
// הסמן לתחילת הביאור: העורך חוזר לחלק הראשון
const { TextSelection } = await import('prosemirror-state')
iv.dispatch(iv.state.tr.setSelection(TextSelection.atStart(iv.state.doc)))
await w(50)
out.relocatedToFirst = pw.live.row.el.parentElement?.dataset.from === '0'
await w(600)
out.afterRepag = document.activeElement.classList.contains('pw-ed')
// חלקי מול מלא
const v = app.view,
  cmp = []
for (const [k, f] of [
  [0, () => v.dispatch(v.state.tr.insertText(long.repeat(3), 20))],
  [
    1,
    () => {
      const ns = []
      v.state.doc.descendants((n, pos) => {
        if (n.type.name === 'note') {
          ns.push([pos, n])
          return false
        }
      })
      const q = ns.find(x => x[1].textContent.length > 2000)
      v.dispatch(v.state.tr.insertText(long.repeat(4), q[0] + 5))
    }
  ],
  [2, () => v.dispatch(v.state.tr.delete(40, 400))]
]) {
  f()
  pw.paginate()
  const a = shape() + JSON.stringify(pw.pages.map(p => p.brk && p.brk.pos))
  pw.paginate(true)
  const b = shape() + JSON.stringify(pw.pages.map(p => p.brk && p.brk.pos))
  cmp.push(a === b)
}
out.cmp = cmp
out.exact2 = geo()
return out
