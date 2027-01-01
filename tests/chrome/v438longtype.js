// כתיבה בחיבור ארוך: הסימונים של כל פסקה נמצאים בלי לעבור על כל גבולות העמודים, והם אותם סימונים. ביאור שנחלק בין עמודים
// נכתב בעמוד הראשון שלו, והאחרים מציגים עותק
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { pwKey } = await import('ky/src/ui/pages/pagewrite/shared.js')
const o = {}
Object.assign(app.prefs, { writeLayout: 'pages', view: 'write', hugePages: true })
app.ui.applyLayout()
await settle(300)
const pw = app.pageWrite,
  words = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים בשעת העריכה'.split(' ')
const still = async () => {
  let was = ''
  for (let same = 0, i = 0; i < 200 && same < 5; i++) {
    await new Promise(r => setTimeout(r, 100))
    const now = pw.pages.map(p => p.uid).join()
    same = now === was && !pw.needFull && !pw.redo && !pw.capFix ? same + 1 : 0
    was = now
  }
}
const meta = newDocMeta('ארוך')
applyNewDocLayout(meta, 'plain')
meta.settings.printLayout = true
meta.layout.body.columns = 2
let seed = 3
const sys = meta.systems.find(s => s.role === 'foot').id,
  rnd = n => (seed = (seed * 16807) % 2147483647) % n,
  text = n => ({ type: 'text', text: Array.from({ length: n }, () => words[rnd(words.length)]).join(' ') + ' ' }),
  content = Array.from({ length: 90 }, (_, i) => {
    const note = { type: 'note', attrs: { sys, id: 'n' + i }, content: [text(i % 5 ? 12 : 400)] }
    return { type: 'paragraph', content: i % 3 ? [text(20 + rnd(90))] : [text(20 + rnd(90)), note, text(8)] }
  })
F.addTab(F.makeTab(app.view.state.schema.nodeFromJSON({ type: 'doc', content }), meta))
await still()

const { set } = pwKey.getState(app.view.state),
  shown = app.view.someProp('decorations', f => (f(app.view.state) === set ? set : null)),
  slow = Object.getPrototypeOf(set).forChild,
  list = d => JSON.stringify(d.find().map(x => [x.from, x.to, x.spec.key]))
let marked = 0,
  same = true
app.view.state.doc.forEach((node, offset) => {
  const quick = list(set.forChild(offset, node))
  same &&= quick === list(slow.call(set, offset, node))
  if (quick !== '[]') marked++
})
o.marks = [shown === set, Object.hasOwn(set, 'forChild'), marked > 5 || marked, same]

const clips = Map.groupBy(pw.paper.querySelectorAll('.pw-clip'), c => c.dataset.nid),
  split = [...clips.values()].filter(c => c.length > 1)
o.split = [
  split.length > 2 || split.length,
  split.every(parts => {
    const [first, ...rest] = parts.sort((a, b) => a.dataset.from - b.dataset.from),
      row = pw.rows.get(first.dataset.nid)
    return row.el.parentElement === first && rest.every(c => c.querySelector('.pw-clone'))
  })
]
o.errors = app.errors.length
return o
