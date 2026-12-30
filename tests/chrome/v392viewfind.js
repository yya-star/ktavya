// חיפוש: רק בקטע המסומן, קבוצות בהחלפה ($1), רשימת הסימנים, ועיצוב – גופן, גודל, צבע, הדגשת רקע, קו תחתון, יישור וכותרות
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const { fillGroups } = await import('ky/src/ui/shell/findwild.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const { nodes: N, marks: M } = schema
const o = {}
await app.file.newDoc('plain')
await wait(500)
const v = app.view
const P = (parts, attrs) =>
  N.paragraph.create(
    { id: newId(), ...attrs },
    [].concat(parts).map(p => (typeof p === 'string' ? schema.text(p) : p))
  )
const fill = (...blocks) => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, blocks))
const texts = () => {
  const out = []
  v.state.doc.forEach(n => out.push(n.textContent))
  return out
}
runCommand('replace')
await wait(300)
const bar = document.querySelector('.findbar')
const q = bar.querySelector('#ky-find-q'),
  r = bar.querySelector('#ky-find-r')
const type = async (input, text) => {
  input.value = text
  input.dispatchEvent(new Event('input'))
  await wait(200)
}
const hits = () => bar.querySelectorAll('.fres button').length
const click = async name => {
  ;[...bar.querySelectorAll('button')].find(b => b.textContent === name).click()
  await wait(200)
}
const scope = bar.querySelector('.fscope select')
const pickScope = async value => {
  scope.value = value
  scope.dispatchEvent(new Event('change'))
  await wait(150)
}
const undo = async () => {
  runCommand('undo')
  await wait(100)
}

// ---------- בקטע המסומן ----------
fill(P('אחד שלום'), P('שניים שלום'), P('שלושה שלום'))
await type(q, 'שלום')
o.all = hits()
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1)))
await pickScope('sel')
o.noSelection = scope.value
const second = v.state.doc.child(0).nodeSize
v.dispatch(
  v.state.tr.setSelection(TextSelection.create(v.state.doc, second + 1, second + v.state.doc.child(1).nodeSize - 1))
)
await pickScope('sel')
o.inSelection = hits()
await type(r, 'ברכה גדולה')
await click('החלף הכול')
o.replaced = texts()
o.rangeKept = [scope.value, hits()]
await undo()
o.undone = texts()[1]
await pickScope('doc')

// ---------- ביטוי עם קבוצות ----------
const regex = [...bar.querySelectorAll('label')]
  .find(l => l.textContent.includes('ביטוי רגולרי'))
  .querySelector('input')
regex.click()
await wait(100)
const lists = [...bar.querySelectorAll('select[title="סימנים מיוחדים"]')]
o.wild = lists.map(s => [...s.options].some(x => x.value === '\\d' || x.value === '$1'))
fill(P('פרק 12 סימן 7'))
await type(q, '([א-ת]+) (\\d+)')
await type(r, '$2 ב$1')
await click('החלף הכול')
o.groups = texts()
o.fill = [fillGroups('$1$2-$$-$&-\\1', ['אב', 'א', 'ב']), fillGroups('$12', ['אב', 'א']), fillGroups('$3', ['אב', 'א'])]
regex.click()
await wait(100)
o.special = [...lists[0].options].some(x => x.value === '^p')

// ---------- עיצוב ----------
const red = M.color.create({ color: '#c00000' }),
  mark = M.highlight.create({ color: '#ffff00' })
const setup = () =>
  fill(
    P(['רגיל ', schema.text('אדום', [red]), ' ', schema.text('מודגש ברקע', [mark])]),
    P([
      schema.text('גדול', [M.size.create({ pt: 20 })]),
      ' ',
      schema.text('דויד', [M.font.create({ family: 'David Libre' })])
    ]),
    P([schema.text('מתחת', [M.underline.create()]), ' סוף'], { align: 'center' }),
    N.heading.create({ id: newId(), level: 2 }, schema.text('כותרת'))
  )
setup()
await type(q, '')
await type(r, '')
await click('עיצוב ▾')
const field = name => bar.querySelector(`.ffmt [aria-label="${name}"]`)
const set = async (name, value) => {
  const f = field(name)
  f.value = value
  f.dispatchEvent(new Event('change'))
  await wait(120)
}
const found = () => [...bar.querySelectorAll('.fres button b')].map(b => b.textContent)
const colour = async (at, name) => {
  bar.querySelectorAll('.ffmt .ffcolor')[at].click()
  await wait(60)
  ;[...document.querySelectorAll('.menu .mi')].find(m => m.textContent.trim().replace('✓', '').trim() === name).click()
  await wait(200)
}
await set('גודל הגופן לחיפוש', '20')
o.size = found()
await set('גודל הגופן לחיפוש', '')
await set('גופן לחיפוש', 'David Libre')
o.font = found()
await set('גופן לחיפוש', '')
await colour(0, '#c00000')
o.color = found()
await colour(0, 'לא משנה')
await colour(1, 'כל צבע')
o.highlight = found()
await colour(1, 'לא משנה')
await set('קו תחתון לחיפוש', 'yes')
o.underline = found()
await set('קו תחתון לחיפוש', '')
await set('יישור לחיפוש', 'center')
o.align = found()
await set('יישור לחיפוש', '')
await set('סגנון פסקה לחיפוש', 'h2')
o.heading = found()

// החלפה: הכותרת הופכת לכותרת 3 ומיושרת לשמאל, והאדום לכחול מודגש
await set('סגנון פסקה להחלפה', 'h3')
await set('יישור להחלפה', 'left')
await click('החלף הכול')
o.toHeading = [v.state.doc.child(3).type.name, v.state.doc.child(3).attrs.level, v.state.doc.child(3).attrs.align]
await undo()
o.headingBack = v.state.doc.child(3).attrs.level
await click('בלי עיצוב')
await colour(0, '#c00000')
await colour(3, '#ffff00')
await set('גודל הגופן להחלפה', '18')
await set('קו תחתון להחלפה', 'add')
await click('החלף הכול')
o.marks = v.state.doc
  .child(0)
  .child(1)
  .marks.map(m => [m.type.name, m.attrs.color || m.attrs.pt || ''])
  .sort((a, b) => (a[0] < b[0] ? -1 : 1))
o.text = texts()[0]
await click('בלי עיצוב')
o.cleared = found().length
document.querySelector('.findbar .fclose').click()
return o
