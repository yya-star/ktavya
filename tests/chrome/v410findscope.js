// היקף החיפוש: רק בגוף, רק בביאורים וסוג ביאור אחד, גם בהחלפה; והאפשרויות שסומנו נזכרות בפתיחה הבאה
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { createFind, findKey } = await import('ky/src/ui/shell/find.js')
const { loadPrefs } = await import('ky/src/io/storage.js')
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms))
const N = schema.nodes,
  T = t => schema.text(t)
const note = (id, sys, ...kids) => N.note.create({ id, sys }, kids)
const open = (title, ...kids) => {
  const meta = newDocMeta(title)
  addTab(makeTab(N.doc.create(null, [N.paragraph.create({ id: 'p-' + title }, kids)]), meta))
  return meta
}
const o = {}
const [a, b, c] = newDocMeta('').systems.map(s => s.id)
open(
  'שניים',
  T('ספר אחד '),
  note('n1', a, T('ספר ראשון'), note('n3', b, T('ספר פנימי'))),
  T(' ספר '),
  note('n2', b, T('ספר שני'))
)
await wait()
app.ui.find(true)
const box = document.querySelector('.findbar'),
  select = box.querySelector('select[title="היקף החיפוש"]'),
  [query, replacement] = box.querySelectorAll('input[type=text]')
const pick = value => {
  select.value = value
  select.dispatchEvent(new Event('change'))
}
const tick = (name, on) => {
  const label = [...box.querySelectorAll('.fopts label')].find(l => l.textContent.trim() === name),
    input = label.querySelector('input')
  input.checked = on
  input.dispatchEvent(new Event('change'))
}
const hits = () => findKey.getState(app.view.state).hits.map(h => h.nid || 'גוף')
const all = { body: 'body', notes: 'notes', first: 'sys:' + a, second: 'sys:' + b }
const inEach = () =>
  Object.fromEntries(
    Object.entries(all).map(([k, v]) => {
      pick(v)
      return [k, hits()]
    })
  )
query.value = 'ספר'
query.dispatchEvent(new Event('input'))
await wait()
const names = [...select.options].map(x => x.value)
o.options = names.map(v => v.replace(a, 'א').replace(b, 'ב'))
o.unused = names.includes('sys:' + c)
o.labels = [...select.querySelectorAll('optgroup option')].map(x => x.textContent)
o.tickGone = !box.textContent.includes('גם בביאורים')
o.doc = hits()
o.plain = inEach()
// גם התווים הכלליים, שעוברים בדרך אחרת
tick('תווים כלליים', true)
o.wild = inEach()
tick('תווים כלליים', false)
// החלפת הכול נוגעת רק בהיקף, ובפעולה אחת
const before = app.view.state.doc
replacement.value = 'חיבור'
;[...box.querySelectorAll('button')].find(x => x.textContent === 'החלף הכול').click()
o.replaced = app.view.state.doc.textContent
runCommand('undo')
o.undone = app.view.state.doc.eq(before)

// חיבור שאין בו סוג הביאור הזה: חוזרים לחיבור כולו
open('אחד', T('ספר '), note('m1', a, T('ספר')))
await wait(400)
o.other = [select.value, select.querySelectorAll('optgroup').length, hits().length]

// האפשרויות נזכרות; היקף לא
const button = box.querySelector('.fmoreopts')
o.button = [button.textContent]
pick('body')
o.button.push(button.textContent)
pick('doc')
o.button.push(button.textContent)
tick('התעלם מפיסוק', true)
tick('התעלם מניקוד', false)
tick('ביטוי רגולרי', true)
tick('תווים כלליים', true)
pick('body')
o.button.push(button.textContent)
o.saved = loadPrefs().findTicks
const again = createFind(document.createElement('div'))
o.again = [
  again.scope,
  ...['punct', 'nikud', 'wild', 'regex', 'cs'].map(k => [k, again.checks[k].checked, again.checks[k].disabled])
]
app.prefs.findTicks = { nikud: 'x', wild: true, regex: true, other: true }
const odd = createFind(document.createElement('div'))
o.odd = [odd.o.nikud, odd.o.wild, odd.o.regex, 'other' in odd.o]
// חיפוש והחלפה לא מלאים: כמו קודם, עם התיבה "גם בביאורים"
app.prefs.wordFind = false
const old = createFind(document.createElement('div'))
o.old = [old.box.textContent.includes('גם בביאורים'), [...old.scopeSel.options].map(x => x.value), old.o.punct]
return o
