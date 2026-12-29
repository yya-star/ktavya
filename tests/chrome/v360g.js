// חיפוש לפי עיצוב והחלפה בעיצוב: בלי טקסט – כל הטקסט בעיצוב; עם טקסט – רק תוצאות בעיצוב;
// החלפה בשדה ריק עם עיצוב – רק העיצוב משתנה; עם טקסט – הטקסט החדש מקבל את העיצוב
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const N = schema.nodes,
  M = schema.marks
const T = (t, ...m) =>
  schema.text(
    t,
    m.map(x => M[x].create())
  )
addTab(
  makeTab(
    N.doc.create(null, [
      N.paragraph.create({ id: 'a' }, [T('כתב '), T('רש״י', 'bold'), T(' וגם רש״י בלי הדגשה')]),
      N.paragraph.create({ id: 'b' }, [T('ועוד '), T('רש״י', 'bold'), T(' ו'), T('תוספות', 'bold')])
    ]),
    newDocMeta('עיצוב')
  )
)
await w(300)
const v = app.view
app.ui.find(true)
await w(100)
const box = document.querySelector('.findbar')
const [qIn, rIn] = box.querySelectorAll('input[type=text]')
const btn = label => [...box.querySelectorAll('button')].find(b => b.textContent.startsWith(label))
const choose = async (label, value) => {
  const s = box.querySelector(`select[aria-label="${label}"]`)
  s.value = value
  s.dispatchEvent(new Event('change'))
  await w(50)
}
const set = async (input, value) => {
  input.value = value
  input.dispatchEvent(new Event('input'))
  await w(250)
}
const runs = () => {
  const out = []
  v.state.doc.descendants(n => {
    if (n.isText) out.push(n.marks.map(m => m.type.name).join('+') + ':' + n.text)
  })
  return out
}
const r = {}
btn('עיצוב').click()
await w(50)
r.rowOpen = !box.querySelector('.ffmt').hidden
await set(qIn, 'רש״י')
r.plain = box.querySelector('.fcount').textContent
await choose('מודגש לחיפוש', 'yes')
r.boldOnly = box.querySelector('.fcount').textContent
r.button = btn('עיצוב').textContent
// כל "רש״י" המודגש – לסגנון התו "מקור" ובלי הדגשה, בלי לשנות את הטקסט
await choose('סגנון תו להחלפה', 'source')
await choose('מודגש להחלפה', 'remove')
rIn.value = ''
btn('החלף הכול').click()
await w(100)
r.formatOnly = runs()
// בלי טקסט: כל הטקסט המודגש שנשאר
await set(qIn, '')
r.allBold = box.querySelector('.fcount').textContent
btn('בלי עיצוב').click()
await w(100)
r.cleared = btn('עיצוב').textContent
btn('סגירה')?.click()
document.querySelector('.findbar [title^="סגירה"]')?.click()
return r
