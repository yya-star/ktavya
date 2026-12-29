const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta, FORMAT_VERSION } = await import('ky/src/doc/model.js')
const N = S.nodes

const { layoutDocument } = await import('ky/src/layout/layout.js')
const { geometry } = await import('ky/src/layout/engine/measure.js')
const { paginate } = await import('ky/src/layout/engine/paginate.js')
const { Style } = await import('ky/src/layout/lines/widths.js')
const measure = document.createElement('div'),
  out = document.createElement('div')
document.body.append(measure, out)
const m = newDocMeta('דוגמה')
m.settings.printLayout = false
const step = Math.floor(geometry(m, 0).ch)
const pages = n =>
  paginate(m, {
    bodyEnd: n * step,
    candList: Array.from({ length: n }, (_, i) => (i + 1) * step),
    streams: [],
    markers: [],
    forced: new Set(),
    issues: []
  })
const exact = pages(5000).length === 5000
let blocked = false
try {
  pages(5001)
} catch (e) {
  blocked = e.message.includes('מגבלת העמודים')
}
app.prefs.layoutEngine = 'lines'
const para = (id, content, attrs = {}) => N.paragraph.create({ id, ...attrs }, content)
m.layout.sections.forEach(s => {
  if (s.systems.includes('s1')) s.position = 'hidden'
})
const doc = N.doc.create(null, [
  para('a', N.index_entry.create({ term: 'hiddenIndex' })),
  para('b', N.note.create({ id: 'hidden1', sys: 's1' }, S.text('hiddenNote'))),
  para('c', [N.word_object.create({ key: 'obj', label: 'object' }), S.text('אחרי העצם')], { dropcap: 2 }),
  para('d', S.text('סוףדוגמה'))
])
const r = await layoutDocument(doc, m, measure, out)
const atoms =
  r.engine === 'lines' && out.textContent.includes('סוףדוגמה') && !/hiddenNote|hiddenIndex/.test(out.textContent)
const chapters = N.doc.create(null, [
  para('before', S.text('פתיחה')),
  N.heading.create({ id: 'h', level: 1 }, S.text('פרקשני')),
  para('after', S.text('המשך'))
])
const parity = []
for (const engine of ['lines', 'book'])
  for (const firstPage of [1, 2])
    for (const mode of ['odd', 'even']) {
      app.prefs.layoutEngine = engine
      const meta = newDocMeta('פרקים')
      meta.settings.printLayout = false
      meta.layout.page.firstPage = firstPage
      meta.styles.heading[1].startOn = mode
      await layoutDocument(chapters, meta, measure, out)
      const index = [...out.querySelectorAll('.page')].findIndex(p => p.textContent.includes('פרקשני'))
      if (index < 1 || ((firstPage + index) % 2 === 1) !== (mode === 'odd'))
        parity.push({ engine, firstPage, mode, index })
    }
const st = new Style(getComputedStyle(out), false)
Style.reset()
st.keep('X', 'a', 3)
st.keep('X', 'a', 4)
const replace = Style.size === 1 && st.seen('X', 'a') === undefined
Style.size = 300000
st.keep('Y', 'a', 5)
const bounded = replace && Style.size === 1 && st.seen('X', 'a') === undefined && st.seen('Y', 'a') === 5
Style.reset()
measure.remove()
out.remove()
return { exact, blocked, atoms, parity, bounded }
