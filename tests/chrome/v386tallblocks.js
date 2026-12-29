const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta, FORMAT_VERSION } = await import('ky/src/doc/model.js')
const N = S.nodes

const { layoutDocument } = await import('ky/src/layout/layout.js')
const { Places } = await import('ky/src/layout/lines/places.js')
const { Flow } = await import('ky/src/layout/lines/flow.js')
const measure = document.createElement('div'),
  out = document.createElement('div')
document.body.append(measure, out)
app.prefs.layoutEngine = 'lines'
const m = newDocMeta('יחידות גבוהות')
m.settings.printLayout = false
m.styles.heading[1].size = 48
const title = 'כותרת גבוהה '.repeat(36) + 'סוףכותרת'
const heading = N.heading.create({ id: 'h', level: 1 }, S.text(title))
const para = N.paragraph.create(
  { id: 'p', keepTogether: true, widow: true },
  S.text('תוכן הפסקה '.repeat(520) + 'סוףפסקה')
)
const r = await layoutDocument(N.doc.create(null, [heading, para]), m, measure, out)
const complete = (id, size) => {
  const spans = r.ledger.filter(x => x[0] === id)
  return spans.length > 1 && spans.at(-1)[2] === size && spans.every((x, i) => x[1] === (i ? spans[i - 1][2] : 0))
}
const header = complete('h', heading.content.size) && out.textContent.includes('סוףכותרת')
const body = complete('p', para.content.size) && out.textContent.includes('סוףפסקה')
const item = { lines: [{}, {}, {}, {}], widow: true }
const flow = new Flow([item], [], { height: 40, longBlocks: true, widows: 1, orphans: 1 })
const legal = [1, 2, 3].map(n => flow.legal(0, n))
const note = N.note.create({ id: 'n', sys: 's1' }, S.text('סיום'))
const text = N.paragraph.create({ id: 'a' }, [S.text('ראש'), note])
const places = new Places(
  [{ ledger: [['a', 0, 10]] }, { ledger: [] }, { ledger: [['n', 0, 4]] }],
  [
    { key: 'a', node: text, wrap: [] },
    { end: true, key: 'n', node: note, wrap: [] }
  ],
  []
)
const endnote = [places.page('n'), places.find(new Set(['n'])).get('n')]
measure.remove()
out.remove()
return { engine: r.engine, header, body, legal, endnote, clipped: r.issues.some(x => x.kind === 'clip') }
