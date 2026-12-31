// חיפוש והחלפה עם סימנים מיוחדים (^p ^l ^# ^& ...), ובחירה של כל התוצאות או של הפסקאות שלהן
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { search } = await import('ky/src/ui/shell/find.js')
const N = schema.nodes
const P = (...kids) => N.paragraph.create({ id: 'p' + Math.random() }, kids)
const T = t => schema.text(t)
addTab(
  makeTab(
    N.doc.create(null, [
      P(T('שורה שבורה מ')),
      P(T('PDF באמצע משפט')),
      P(T('מספר 12 ו־345')),
      P(T('לפני'), N.hard_break.create(), T('אחרי'))
    ]),
    newDocMeta('מיוחד')
  )
)
await w(300)
const v = app.view
const o = { nikud: true, punct: false, cs: false, word: false, regex: false, notes: true, finals: false }
const texts = () => {
  const out = []
  v.state.doc.forEach(n => out.push(n.textBetween(0, n.content.size, '', '↵')))
  return out
}
const r = {}
r.paraBreaks = search(v.state.doc, '^p', o).length
r.digits = search(v.state.doc, '^#', o).length
r.threeDigits = search(v.state.doc, '^#^#^#', o).map(h => h.match)
r.lineBreak = search(v.state.doc, '^l', o).length
r.anyChar = search(v.state.doc, 'ש^?ורה', o).length
// דרך סרגל החיפוש: איחוד שורה שבורה, ^& ופיצול
app.ui.find(true)
await w(100)
const box = document.querySelector('.findbar')
const [qIn, rIn] = box.querySelectorAll('input[type=text]')
const btn = label => [...box.querySelectorAll('button')].find(b => b.textContent === label)
const set = async (input, value) => {
  input.value = value
  input.dispatchEvent(new Event('input'))
  await w(250)
}
const run = async (q, rv) => {
  await set(qIn, q)
  rIn.value = rv
  btn('החלף הכול').click()
  await w(100)
}
await run('מ^pPDF', 'מ PDF')
r.joined = texts()
await run('12', '(^&)')
r.found = texts()[1]
await run(' ו־', '^p')
r.split = texts()
await run('^l', ' ')
r.noBreak = texts().at(-1)
r.specialMenu = [...box.querySelectorAll('select[aria-label="סימנים מיוחדים"]')].map(s => s.options.length)
// בחירת כל התוצאות ובחירת הפסקאות
await set(qIn, 'ש')
r.count = box.querySelector('.fcount').textContent
btn('בחירת כל התוצאות').click()
const sel = () => v.state.selection
r.selAll = { type: sel().toJSON().type, ranges: sel().ranges.length }
btn('בחירת הפסקאות').click()
r.selParas = {
  ranges: sel().ranges.length,
  whole: sel().ranges.every(x => x.$from.parentOffset === 0 && x.$to.parentOffset === x.$to.parent.content.size)
}
app.ui.find && document.querySelector('.findbar [title^="סגירה"]')?.click()
return r
