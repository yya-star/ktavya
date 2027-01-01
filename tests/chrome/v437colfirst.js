// פתיחה בשני טורים: עמוד שהחישוב יודע שהוא גולש מתקצר לפני הציור, ולא בסבב נוסף שמצייר את כל הדפים
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const o = {}
Object.assign(app.prefs, { writeLayout: 'pages', view: 'write', hugePages: true })
app.ui.applyLayout()
await settle(300)
const pw = app.pageWrite,
  words = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים בשעת העריכה'.split(' ')
const still = async () => {
  let was = ''
  for (let same = 0, i = 0; i < 200 && same < 5; i++) {
    await new Promise(r => setTimeout(r, 100))
    const now = pw.pages.map(p => p.uid).join()
    same = now === was && !pw.needFull && !pw.redo && !pw.capFix ? same + 1 : 0
    was = now
  }
}
// כמה פעמים העמודים צוירו בגלל גלישה שהתגלתה אחרי הציור
let again = 0
const fix = pw.colFix
pw.colFix = function (...a) {
  fix.apply(this, a)
  if (this.capFix) again++
}
o.rounds = []
for (const start of [1, 4, 12]) {
  let seed = start
  const rnd = n => (seed = (seed * 16807) % 2147483647) % n,
    text = n => ({ type: 'text', text: Array.from({ length: n }, () => words[rnd(words.length)]).join(' ') + ' ' }),
    meta = newDocMeta('טורים')
  applyNewDocLayout(meta, 'plain')
  meta.settings.printLayout = true
  meta.layout.body.columns = 2
  const sys = meta.systems.find(s => s.role === 'foot').id,
    content = Array.from({ length: 160 }, (_, i) => {
      const body = text(15 + rnd(90))
      if (i % 2) return { type: 'paragraph', content: [body] }
      const note = { type: 'note', attrs: { sys, id: 'n' + i }, content: [text(4 + rnd(20))] }
      return { type: 'paragraph', content: [body, note, text(8)] }
    })
  again = 0
  F.addTab(F.makeTab(app.view.state.schema.nodeFromJSON({ type: 'doc', content }), meta))
  await still()
  const last = pw.pages.length > 20 || pw.pages.length
  o.rounds.push([start, again, last])
}
o.errors = app.errors.length
return o
