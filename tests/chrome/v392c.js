// גובה של הערה קצרה עם הזחת שורה שנייה, וחיבור ארוך בשני טורים: כמה פעמים הוא מעומד בפתיחה, ושאף עמוד לא גולש
const m = x => import('ky/src/' + x + '.js')
const { app } = await m('ctx')
const { schema: S } = await m('doc/schema')
const { newDocMeta } = await m('doc/model')
const { makeTab, addTab } = await m('io/fileops')
const { applyNewDocLayout } = await m('ui/pages/printlayout')
const { services } = await m('ctx/services')
const { events } = await m('ctx/events')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const words = (n, k) => {
  const V = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
  return Array.from({ length: n }, (_, i) => V[(i * 7 + k) % V.length]).join(' ')
}
let docs = 0
const open = async (texts, change) => {
  const id = 'd' + docs++ + '-'
  const meta = applyNewDocLayout(newDocMeta('בדיקה'))
  const sys = meta.systems.find(s => s.role !== 'side' && !s.nestedOnly)
  change(meta, sys)
  const blocks = texts.map(([body, note], i) =>
    S.nodes.paragraph.create({ id: id + 'p' + i }, [
      S.text(body + ' '),
      S.nodes.note.create({ id: id + 'n' + i, sys: sys.id }, S.text(note))
    ])
  )
  addTab(makeTab(S.nodes.doc.create(null, blocks), meta))
  app.ui.writeLayout('pages')
}

const notes = [
  ['גוף', 'קצרה'],
  ['גוף', words(60, 1)],
  ['גוף', 'עוד קצרה']
]
const shown = () => [...document.querySelectorAll('.paper .pw-sys .pw-txt')]
await open(notes, () => {})
await wait(1200)
const plain = shown().map(e => e.getBoundingClientRect().height)
await open(notes, (meta, sys) => (sys.smartIndent = true))
await wait(1200)
const rows = shown()
o.shortSame = [0, 2].map(i => Math.abs(rows[i].getBoundingClientRect().height - plain[i]) < 0.5)
o.indented = [0, 1, 2].map(i => parseFloat(getComputedStyle(rows[i], '::before').width) > 10)

const runs = []
events.on('pagewrite', e => runs.push(e.pages))
await open(
  Array.from({ length: 160 }, (_, i) => [words(90 + (i % 50), i), words(20 + (i % 30), i)]),
  meta => (meta.layout.body.columns = 2)
)
let last = -1
for (let i = 0; i < 40 && (last !== runs.length || !runs.length); i++) {
  last = runs.length
  await wait(1500)
}
const pw = services.pageWrite,
  H = pw.geom().H,
  ratio = pw.ratio()
let top = pw.paper.getBoundingClientRect().top,
  over = 0
for (const page of pw.pages) {
  const e = pw.pageEls.get(page.uid)
  if ((e.foot.getBoundingClientRect().bottom - top) / ratio - H > 1) over++
  top = e.gap.getBoundingClientRect().bottom
}
o.columns = { long: pw.pages.length > 20, over, fewRuns: runs.length <= 4 }
return o
