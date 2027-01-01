// "יישור טורים" בפריסת הדפסה: קודם בלי שורה בודדת של פסקה בקצה טור, ורק אם אי אפשר – איתה.
// החלונית מראה אותם טורים, והמשך כתיבה לא מחשב את היישור מחדש
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { colBottoms } = await import('ky/src/ui/pages/pagewrite/colbal.js')
const { alignColumns } = await import('ky/src/ui/pages/colalign.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const words = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים בשעת העריכה'.split(' ')
let seed = 4177
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const text = n => S.text(Array.from({ length: n }, () => words[(rnd() * words.length) | 0]).join(' '))
const parts = []
for (let i = 0; i < 30; i++) {
  parts.push(S.nodes.heading.create({ id: newId(), level: 1 }, S.text('פרק ' + (i + 1))))
  for (let k = 2 + ((rnd() * 4) | 0); k; k--)
    parts.push(S.nodes.paragraph.create({ id: newId() }, text(12 + ((rnd() * 75) | 0))))
}
app.prefs.newDocLayout = 'print'
const meta = PL.applyNewDocLayout(newDocMeta('טורים'))
meta.layout.body.columns = 2
meta.styles.heading[1] = { ...meta.styles.heading[1], cols: 1 }
F.addTab(F.makeTab(S.nodes.doc.create(null, parts), meta))
app.ui.setView('write')
app.ui.writeLayout('pages')
await w(3000)
const dom = app.view.dom,
  css = () => document.getElementById('pw-colbal-css').textContent
// פסקאות שנחתכות בין שני הטורים ומשאירות שורה אחת בצד אחד
const lone = () => {
  const box = dom.getBoundingClientRect(),
    mid = (box.left + box.right) / 2
  let n = 0
  for (const p of dom.querySelectorAll(':scope>p[data-bid]')) {
    if (p.querySelector('.pw-w')) continue
    const r = document.createRange()
    r.selectNodeContents(p)
    const sides = [new Set(), new Set()]
    for (const x of r.getClientRects()) if (x.width > 2) sides[x.left > mid ? 0 : 1].add(Math.round(x.top))
    if (sides[0].size && sides[1].size && Math.min(sides[0].size, sides[1].size) === 1) n++
  }
  return n
}
const uneven = () => colBottoms(dom, 2).filter(b => b.length > 1 && Math.max(...b) - Math.min(...b) > 1).length
// היישור האוטומטי עושה רק את החלק הראשון, בלי הסרת שורות בודדות: ממנו מודדים
await alignColumns({ quiet: true })
await w(300)
const was = { lone: lone(), uneven: uneven() }
await alignColumns()
await w(300)
const now = { lone: lone(), uneven: uneven() }
const rules = css()
// התצוגה בחלונית ההדפסה – אותם טורים כמו בדפים
const { PrintPane } = await import('ky/src/ui/pages/printpane.js')
const list = new PrintPane(document.createElement('div'), () => {})
document.body.append(list.wrap)
await list.update()
const text0 = p => p.textContent.slice(0, 40)
const sheet = list.sheet(0),
  box = document.createElement('div')
box.style.cssText = 'position:absolute;left:0;top:0'
document.body.append(box)
box.append(sheet)
const column = (p, edge) => {
  const r = document.createRange(),
    b = edge.getBoundingClientRect()
  r.selectNodeContents(p)
  const rows = [new Set(), new Set()]
  for (const x of r.getClientRects())
    if (x.width > 2) rows[x.left > (b.left + b.right) / 2 ? 0 : 1].add(Math.round(x.top))
  return rows.map(s => s.size).join('/')
}
const flow = sheet.querySelector('.pw-pane-cols'),
  inPane = [...flow.querySelectorAll(':scope>p[data-bid]')].slice(0, 5),
  inPage = inPane.map(p => dom.querySelector('p[data-bid="' + CSS.escape(p.dataset.bid) + '"]'))
const samePane =
  inPane.length > 2 &&
  inPane.every((p, i) => text0(p) === text0(inPage[i]) && column(p, flow) === column(inPage[i], dom))
box.remove()
list.wrap.remove()
// ממשיכים לכתוב: הכללים נשארים כמו שהם
app.view.dispatch(app.view.state.tr.insertText('מילה ', parts[0].nodeSize + 1))
await w(1500)
return {
  fewerLone: now.lone < was.lone,
  notLessEven: now.uneven <= was.uneven,
  keptWhileTyping: !!rules && css() === rules,
  samePane
}
