// חיפוש בחיבור ארוך: התוצאות מלאות, אבל מסומנות רק סביב המקום המוצג, והסימון הולך עם הגלילה
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { search, findKey } = await import('ky/src/ui/shell/find.js')
const o = {}
const until = async ok => {
  for (let i = 0; i < 100 && !ok(); i++) await new Promise(r => setTimeout(r, 50))
  return !!ok()
}
const load = paras => {
  const meta = newDocMeta('חיפוש')
  const content = paras.map(t => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : [] }))
  F.addTab(F.makeTab(app.view.state.schema.nodeFromJSON({ type: 'doc', content }), meta))
}
Object.assign(app.prefs, { writeLayout: 'flow', view: 'write' })
app.ui.applyLayout()

const COUNT = 1500
load(Array.from({ length: COUNT }, (_, i) => `שורה ${i} ובה המילה חיפוש ${'ועוד מילים לדוגמה '.repeat(6)}`))
const view = app.view
app.ui.find(false)
const box = document.activeElement
const query = async q => {
  box.value = q
  box.dispatchEvent(new Event('input', { bubbles: true }))
  await new Promise(r => setTimeout(r, 400))
}
const inView = () =>
  [...view.dom.querySelectorAll('.find-hit, .find-cur')].filter(n => {
    const r = n.getBoundingClientRect()
    return r.bottom > innerHeight * 0.3 && r.top < innerHeight * 0.7
  }).length
const marked = () => view.dom.querySelectorAll('.find-hit, .find-cur').length

await query('חיפוש')
o.hits = findKey.getState(view.state).hits.length === COUNT
o.few = (marked() > 0 && marked() < COUNT / 2) || marked()
o.seen = inView() > 0

view.dom.lastElementChild.scrollIntoView({ block: 'end' })
o.end = await until(() => inView() > 0)
o.endFew = marked() < COUNT / 2 || marked()
o.current = view.dom.querySelectorAll('.find-cur').length

// מעט תוצאות: כולן מסומנות, גם הרחוקות
await query('שורה 14')
o.all = marked() === findKey.getState(view.state).hits.length && marked() > 100
await query('')
o.none = marked()

// הסינון המהיר לא מפסיד תוצאות: כשמתעלמים מפיסוק הוא לא פועל, ובטקסט שאין בו פיסוק התוצאות זהות
let seed = 11
const rnd = n => (seed = (seed * 16807) % 2147483647) % n
const LETTERS = [...'אבגדםמ aAbBΣσςİ\u05b0\u05b8\u05c1\u05bf\u200f\u200e\u202b\u202c\ufeff\u2069']
load(Array.from({ length: 400 }, () => Array.from({ length: rnd(40) }, () => LETTERS[rnd(LETTERS.length)]).join('')))
const doc = app.view.state.doc,
  at = hits => hits.map(h => h.from + '-' + h.to).join()
let found = 0
const lost = []
for (const nikud of [true, false])
  for (const cs of [true, false])
    for (const controls of [undefined, false])
      for (const q of ['אב', 'aB', 'ם', 'σ', 'ς', 'Σa', 'İ', 'i', 'א\u05b0', 'ב\u200fג', 'ד a']) {
        const opts = { nikud, cs, controls, notes: true },
          quick = at(search(doc, q, opts))
        found += quick ? 1 : 0
        if (quick !== at(search(doc, q, { ...opts, punct: true }))) lost.push([q, opts])
      }
o.found = found > 50 || found
o.lost = lost
o.errors = app.errors.length
return o
