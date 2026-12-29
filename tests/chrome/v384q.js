// תצוגת דפים בטורים: חישוב מהמקום שהשתנה נותן אותם עמודים כמו חישוב של כל החיבור, ונעצר כשהחלוקה חוזרת.
// במתג "כל החיבור בכל שינוי" – כמו קודם: כל שינוי מחשב הכל
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { services } = await import('ky/src/ctx/services.js')
const { events } = await import('ky/src/ctx/events.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const sys = M.newDocMeta('x').systems[0].id
const note = t => S.nodes.note.create({ id: newId(), sys }, S.nodes.paragraph.create({ id: newId() }, S.text(t)))
const p = (t, attrs = {}, n = null) =>
  S.nodes.paragraph.create({ id: newId(), ...attrs }, n ? [S.text(t), n, S.text(' ' + long)] : S.text(t))
const h = t => S.nodes.heading.create({ id: newId(), level: 1 }, S.text(t))
const pw = services.pageWrite
const settle = async () => {
  let was = ''
  for (let i = 0, same = 0; i < 80 && same < 4; i++) {
    await w(120)
    const now = cuts() + pw.lastMs
    same = now === was && !pw.redo && !pw.capFix ? same + 1 : 0
    was = now
  }
}
const cuts = () => pw.pages.map(x => (x.brk ? x.brk.kind + x.brk.pos : 'end') + ':' + x.notes.length).join(' ')
// כמה כל עמוד חורג מגובה הדף
const overs = () => {
  const g = pw.geom(),
    ratio = pw.ratio()
  let top = pw.paper.getBoundingClientRect().top
  return pw.pages.map(pg => {
    const e = pw.pageEls.get(pg.uid),
      over = (e.foot.getBoundingClientRect().bottom - top) / ratio - g.H
    top = e.gap.getBoundingClientRect().bottom
    return Math.round(over * 10) / 10
  })
}
const open = async mixed => {
  const meta = PL.applyNewDocLayout(M.newDocMeta('טורים'))
  meta.layout.body.columns = 2
  meta.settings.printLayout = true
  meta.styles.heading[1] = { ...meta.styles.heading[1], cols: 1 }
  const kids = [h('א')]
  for (let i = 0; i < 90; i++) {
    const attrs = mixed && i % 17 === 9 ? { cols: 3 } : {}
    kids.push(
      p(
        long.repeat(2 + (i % 5)) + 'סוף.',
        attrs,
        i % 4 === 1 ? note('ביאור ' + i + ' ' + long.repeat(1 + (i % 3))) : null
      )
    )
    if (i % 13 === 12) kids.push(h('פרק ' + i))
  }
  F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
  app.ui.writeLayout('pages')
  await w(600)
  await settle()
}
const at = share => {
  const doc = app.view.state.doc,
    blocks = []
  doc.forEach((n, pos) => n.type.name === 'paragraph' && blocks.push({ n, pos }))
  return blocks[Math.floor(blocks.length * share)]
}
const send = f => app.view.dispatch(f(app.view.state.tr))
const edits = {
  letter: () => send(tr => tr.insertText('א', at(0.5).pos + 4)),
  words: () => send(tr => tr.insertText(long.repeat(3), at(0.4).pos + 4)),
  erase: () => send(tr => tr.delete(at(0.6).pos + 3, at(0.6).pos + 160)),
  split: () => send(tr => tr.split(at(0.3).pos + 60)),
  note: () => send(tr => tr.insert(at(0.45).pos + 9, note('נוסף ' + long.repeat(2)))),
  remove: () => send(tr => tr.delete(at(0.7).pos, at(0.7).pos + at(0.7).n.nodeSize)),
  start: () => send(tr => tr.insertText('ב', at(0).pos + 2)),
  end: () => send(tr => tr.insertText('ג '.repeat(40), at(0.99).pos + 5))
}
let seen = null
const stop = events.on('pagewrite', () => seen?.())
const o = {}
for (const mixed of [false, true]) {
  const tag = mixed ? 'mixed' : 'plain'
  app.prefs.colPages = 'part'
  await open(mixed)
  o[tag + 'Pages'] = pw.pages.length > 8
  const r = {}
  for (const [name, run] of Object.entries(edits)) {
    if (mixed && !['words', 'split', 'start'].includes(name)) continue
    let fresh = 0,
      full = false
    seen = () => {
      fresh = Math.max(fresh, pw.lastInfo.fresh)
      full ||= pw.lastInfo.full
    }
    run()
    await w(300)
    await settle()
    const part = cuts()
    seen = null
    pw.paginate(true)
    await settle()
    const all = cuts()
    r[name] = part === all && !full
    if (name === 'start') o[tag + 'Stops'] = fresh <= 3
  }
  o[tag] = r
  o[tag + 'Fits'] = overs().every(x => x <= 0.5)
  // המתג על הקודם
  const mine = cuts()
  app.prefs.colPages = 'full'
  pw.paginate(true)
  await settle()
  edits.letter()
  await w(300)
  await settle()
  o[tag + 'OldFull'] = pw.lastInfo.full
}
app.prefs.colPages = 'part'
stop()
app.ui.setView('write')
return o
