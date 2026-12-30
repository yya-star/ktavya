// חיפוש והחלפה: מעברי עמוד, טור ומקטע וסימני ביאור (^m ^n ^b ^f), רשימת הסימנים בקבוצות, לשוניות
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { search } = await import('ky/src/ui/shell/findMatches.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const N = schema.nodes
const meta = newDocMeta('מעברים')
const sys = meta.systems[0].id
const p = t => N.paragraph.create({ id: 'p' + Math.random() }, schema.text(t))
const doc = N.doc.create(null, [
  p('סוף הפרק הראשון'),
  N.page_break.create({ id: 'pb1' }),
  N.paragraph.create({ id: 'p2' }, [
    schema.text('פרק שני '),
    N.note.create({ id: 'n1', sys }, schema.text('ביאור')),
    schema.text(' והמשך')
  ]),
  N.column_break.create({ id: 'cb1' }),
  p('טור הבא'),
  N.section_break.create({ id: 'sb1' }),
  p('מקטע חדש')
])
F.addTab(F.makeTab(doc, meta))
await wait(400)
const count = q => search(app.view.state.doc, q, { nikud: true }).length
o.counts = { m: count('^m'), n: count('^n'), b: count('^b'), f: count('^f'), mWithText: count('הראשון^m') }
// הלשוניות והרשימה בקבוצות
runCommand('replace')
await wait(300)
const box = document.querySelector('.findbar')
o.tabs = [...box.querySelectorAll('.ftab')].map(t => t.textContent + (t.classList.contains('on') ? '*' : ''))
o.groups = [...box.querySelector('select[aria-label="סימנים מיוחדים"]').querySelectorAll('optgroup')].map(g => g.label)
o.fixed = getComputedStyle(box).position
// החלפת ^m בריק – מעבר העמוד נמחק
const q = document.getElementById('ky-find-q'),
  r = document.getElementById('ky-find-r')
q.value = '^m'
q.dispatchEvent(new Event('input'))
r.value = ''
await wait(300)
;[...box.querySelectorAll('button')].find(b => b.textContent === 'החלף הכול').click()
await wait(300)
let pb = 0
app.view.state.doc.descendants(n => {
  if (n.type.name === 'page_break') pb++
})
o.afterReplace = { pageBreaks: pb, paras: app.view.state.doc.childCount }
box.querySelector('.fclose').click()
return o
