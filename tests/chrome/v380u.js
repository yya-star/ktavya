// ביאורים: שורה אחרונה במרכז רק בסוף סימן כשהביאורים ברצף, והזחת שורה שנייה מתחת למילה שאחרי אות הביאור
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, switchTemplate } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const div = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = div('position:absolute;left:-30000px;top:0'),
  out = div('position:absolute;left:0;top:0'),
  o = {}
let ids = 0
const id = () => 'n' + ++ids
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const T = n => S.text(Array.from({ length: n }, (_, i) => voc[(i * 5 + n) % voc.length]).join(' ') + ' ')
const note = (sys, n) => S.nodes.note.create({ id: id(), sys }, [T(n)])
const para = (...kids) => S.nodes.paragraph.create({ id: id() }, kids)
const head = t => S.nodes.heading.create({ id: id(), level: 2, numbered: false }, S.text(t))
const doc = S.nodes.doc.create(null, [
  head('סימן א'),
  para(T(20), note('s1', 31), note('s2', 60), T(20), note('s1', 17), T(5)),
  head('סימן ב'),
  para(T(20), note('s1', 26), note('s2', 45), T(20), note('s1', 38), T(5))
])
const run = async (engine, first, second) => {
  app.prefs.layoutEngine = engine
  const meta = newDocMeta('ב')
  switchTemplate(meta, 'mb')
  for (const s of meta.systems) s.reset = 'h2'
  Object.assign(
    meta.layout.sections.find(s => s.id === 'x1'),
    { lastCenter: first }
  )
  Object.assign(
    meta.layout.sections.find(s => s.id === 'x2'),
    { indent2: second, lastCenter: !!second }
  )
  out.replaceChildren()
  await layoutDocument(doc, meta, measure, out)
}
app.prefs.notesRunIn = 'on'

// 1. ברצף: שורה במרכז בסוף כל סימן ולא בסוף כל ביאור; בלי האפשרות – כל הסימנים רצף אחד
const center = () => {
  const lines = [...out.querySelectorAll('.ln.run')]
  return [
    lines.filter(l => l.style.textAlignLast === 'center').length,
    // בכל שורה כזו נגמר הביאור האחרון של הסימן
    lines
      .filter(l => l.style.textAlignLast === 'center')
      .map(l => [...l.querySelectorAll('.flow-piece')].at(-1).dataset.flowId),
    // סימן חדש בשורה חדשה
    lines.filter(l => l.querySelectorAll('.sl').length && l.firstChild.querySelector('.sl')).length
  ]
}
await run('lines', 'run')
o.run = center()
await run('lines', undefined)
o.plain = center()

// 2. השורה השנייה מתחילה מתחת למילה הראשונה, והשלישית חוזרת לקו של האות
const edges = () =>
  [...out.querySelectorAll('.flow-piece')]
    .filter(p => p.querySelector('.sl') && p.querySelectorAll('.ln').length > 3)
    .map(p => {
      const rows = [...p.querySelectorAll('.ln')],
        right = r => {
          const range = document.createRange()
          range.selectNodeContents(r)
          return Math.max(...[...range.getClientRects()].filter(x => x.width > 1).map(x => x.right))
        }
      const label = p.querySelector('.sl').getBoundingClientRect()
      return [
        Math.abs(right(rows[1]) - label.left) < 1.5,
        Math.abs(right(rows[2]) - label.right) < 1.5,
        rows.at(-1).style.textAlignLast || getComputedStyle(rows.at(-1)).textAlignLast
      ]
    })
await run('lines', undefined, 'label')
o.label = edges()
await run('lines', undefined, true)
o.word = edges().map(x => x[0])
await run('book', undefined, 'label')
o.book = [...out.querySelectorAll('.flow-note[data-indent=label]')].map(p => {
  const label = p.querySelector('.sl').getBoundingClientRect()
  return Math.abs(parseFloat(p.style.getPropertyValue('--ky-indent')) - label.width) < 2
})
return o
