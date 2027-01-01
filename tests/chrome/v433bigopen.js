// פתיחה של חיבור ארוך: הטקסט מצויר פעם אחת, ובטורים תיקון של עמודים שגלשו מחשב רק אותם ומה שזז אחריהם. החלוקה זהה לחישוב
// של כל העמודים מחדש
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { startKey } = await import('ky/src/ui/pages/pagewrite/colflow.js')
const o = {}
const meta = newDocMeta('ארוך')
applyNewDocLayout(meta, 'plain')
meta.settings.printLayout = true
meta.layout.body.columns = 2
const sys = meta.systems.find(s => s.role === 'foot').id,
  words = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים בשעת העריכה'.split(' ')
let seed = 5
const rnd = n => (seed = (seed * 16807) % 2147483647) % n,
  text = n => ({ type: 'text', text: Array.from({ length: n }, () => words[rnd(words.length)]).join(' ') + ' ' })
const content = Array.from({ length: 700 }, (_, i) => {
  if (i % 40 === 0) return { type: 'heading', attrs: { level: 1 }, content: [text(3)] }
  const body = text(15 + rnd(90))
  if (i % 2) return { type: 'paragraph', content: [body] }
  const note = { type: 'note', attrs: { sys, id: 'n' + i }, content: [text(4 + rnd(20))] }
  return { type: 'paragraph', content: [body, note, text(8)] }
})
Object.assign(app.prefs, { writeLayout: 'pages', view: 'write', hugePages: true })
app.ui.applyLayout()
await settle(300)

let drawn = 0
const watch = new MutationObserver(list => {
  for (const { addedNodes } of list) for (const n of addedNodes) if (n.dataset?.bid) drawn++
})
watch.observe(app.view.dom, { childList: true })
const pw = app.pageWrite,
  paginate = pw.paginate,
  passes = []
pw.paginate = function (...args) {
  const was = this.pages
  paginate.apply(this, args)
  if (this.pages !== was) passes.push(this.lastInfo)
}
F.addTab(F.makeTab(app.view.state.schema.nodeFromJSON({ type: 'doc', content }), meta))
const still = async () => {
  let was = ''
  for (let same = 0, i = 0; i < 200 && same < 5; i++) {
    await new Promise(r => setTimeout(r, 100))
    const now = passes.length + '|' + pw.pages.length
    same = now === was && !pw.needFull && !pw.redo && !pw.capFix ? same + 1 : 0
    was = now
  }
}
await still()
watch.disconnect()
// גבול עמוד בתוך טקסט מצייר שוב את הפסקה שלו, ולא את כל החיבור
o.drawn = drawn < content.length * 1.6 || drawn

const ends = () => pw.pages.map(p => p.brk && p.brk.kind + p.brk.pos).join()
const [first, ...fixes] = passes
o.first = [first.full, first.reused]
// בדרך כלל אין סבבי תיקון (v437colfirst), והתיקון עצמו נבדק למטה
o.fixes = fixes.every(p => !p.full)

// תיקון של שני עמודים רחוקים: העמודים שביניהם לא מחושבים
const quick = ends(),
  again = (first, last, keys) => {
    passes.length = 0
    pw.redo = { first, last, keys: new Set(keys) }
    pw.capFix = true
    pw.paginate()
    return passes[0]
  },
  last = pw.pages.length - 10
const two = again(5, last, [startKey(pw.pages[4]), startKey(pw.pages[last - 1])])
o.two = [two.fresh < 20 || two, ends() === quick]
await still()

// אותם תיקונים, כשכל עמוד מחושב שוב
o.all = [again(1, pw.pages.length - 1, pw.capCut.keys()).reused < 3, ends() === quick]
await still()
o.same = ends() === quick
delete pw.paginate
o.errors = app.errors.length
return o
