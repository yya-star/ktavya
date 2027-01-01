// "מי עומד איפה": כל מפרש במקום אחד, החלפה שומרת על הסדר, הזוג והעיצוב, וצורת הדף מתחלפת בלי להתחיל מחדש
const { app } = await import('ky/src/ctx.js')
const model = await import('ky/src/doc/model.js')
const G = await import('ky/src/doc/notegroups.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { makeDraft } = await import('ky/src/ui/dialogs/layoutmaker/draft.js')
const { SIMPLE } = await import('ky/src/ui/dialogs/layoutmaker/simple.js')
const o = {}
const fresh = t => model.readyLayout(t, model.newDocMeta('א').systems)
const by = (L, id) => L.sections.find(s => s.id === id)
const map = L =>
  G.slotsOf(L)
    .filter(x => x.section)
    .map(x => (x.margin ? 'm-' + x.margin : x.position) + ':' + x.section.id)
    .join(' ')
const whole = L => L.sections.length === new Set(L.sections.map(s => s.id)).size
{
  const L = fresh('friedman'),
    look = JSON.stringify([by(L, 'x1').fontSize, by(L, 'x3').fontSize]),
    log = (o.moves = [map(L)]),
    slot = (area, n = 0) => G.slotsOf(L).filter(x => x.area === area)[n]
  const step = () => log.push(map(L) + ' | ' + L.groups.pairs.map(p => p.join('+')))
  G.assign(L, slot('side', 0), by(L, 'x3')) // מהתחתית לצד תפוס: מתחלפים, והזוג ממשיך עם מי שבא
  step()
  G.assign(L, slot('bottom', 1), by(L, 'x1')) // החלפה בתוך הזוג
  step()
  G.assign(L, slot('side', 1), null) // המקום מתפנה
  step()
  G.assign(
    L,
    G.slotsOf(L).find(x => x.margin === 'inner' && !x.section),
    by(L, 'x4')
  )
  step()
  o.kept = [whole(L), JSON.stringify([by(L, 'x1').fontSize, by(L, 'x3').fontSize]) === look]
}
o.shapes = ['mb', 'regular', 'gemara', 'sa'].map(k => {
  const L = fresh('sa')
  G.setShape(L, k)
  const one = map(L)
  G.setShape(L, 'sa')
  return [k, one, map(L), whole(L)]
})
// המסך: כל בחירה משנה את הטיוטה, וצורת הדף נקבעת לפי המקומות
{
  addTab(makeTab(example('mb-right').doc, example('mb-right').meta))
  await new Promise(r => setTimeout(r, 400))
  const d = makeDraft(app.meta, null)
  d.start('mb')
  const box = document.createElement('div'),
    ctx = {
      meta: d.meta,
      asks: () => true,
      nameOf: s => s.title,
      colorOf: () => '#123456',
      changed: d.commit,
      paint() {},
      redraw: () => draw()
    },
    draw = () => box.replaceChildren(...SIMPLE.place(ctx).filter(Boolean)),
    pick = name => box.querySelector('select[aria-label="' + name + '"]'),
    choose = (name, id) => {
      const s = pick(name)
      s.value = id
      s.dispatchEvent(new Event('change'))
    }
  draw()
  o.rows = [...box.querySelectorAll('select')].map(s => s.getAttribute('aria-label'))
  choose('בצד הפנימי', 'x1')
  o.screen = [d.meta.layout.template, pick('בצד הפנימי').value, map(d.meta.layout)]
  choose('בצד הפנימי', '')
  o.out = [d.meta.layout.template, map(d.meta.layout)]
  d.undo()
  o.undo = map(d.meta.layout)
  o.options = [...(pick('בצד הפנימי')?.options || [])].slice(0, 3).map(x => x.textContent)
}
return o
