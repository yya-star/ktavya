// עימוד בטורים: עמוד שנוסה כבר לא מסודר שוב, ועמוד שגלש אחרי הציור מתוקן בסבב אחד. החלוקה זהה לחישוב שבו כל ניסיון נמדד
// מחדש
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { startKey } = await import('ky/src/ui/pages/pagewrite/colflow.js')
const o = {}
const meta = newDocMeta('טורים')
applyNewDocLayout(meta, 'plain')
meta.settings.printLayout = true
meta.layout.body.columns = 2
const sys = meta.systems.find(s => s.role === 'foot').id,
  words = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים בשעת העריכה'.split(' ')
let seed = 5
const rnd = n => (seed = (seed * 16807) % 2147483647) % n,
  text = n => ({ type: 'text', text: Array.from({ length: n }, () => words[rnd(words.length)]).join(' ') + ' ' })
const content = Array.from({ length: 160 }, (_, i) => {
  const body = text(15 + rnd(90))
  if (i % 2) return { type: 'paragraph', content: [body] }
  const note = { type: 'note', attrs: { sys, id: 'n' + i }, content: [text(4 + rnd(20))] }
  return { type: 'paragraph', content: [body, note, text(8)] }
})
Object.assign(app.prefs, { writeLayout: 'pages', view: 'write', hugePages: true })
app.ui.applyLayout()
await settle(300)
F.addTab(F.makeTab(app.view.state.schema.nodeFromJSON({ type: 'doc', content }), meta))
const pw = app.pageWrite
const still = async () => {
  let was = ''
  for (let same = 0, i = 0; i < 200 && same < 5; i++) {
    await new Promise(r => setTimeout(r, 100))
    const now = pw.pages.map(p => p.uid).join()
    same = now === was && !pw.needFull && !pw.redo && !pw.capFix ? same + 1 : 0
    was = now
  }
}
await still()
const shape = () => JSON.stringify(pw.pages.map(p => [p.brk?.kind, p.brk?.pos, p.pads]))
o.pages = pw.pages.length > 20 || pw.pages.length

// ניסיון שחוזר לעמוד שכבר נמדד לא ממלא שוב את העותק
const count = () => {
  const watch = new MutationObserver(() => {})
  watch.observe(pw.exactHost, { childList: true, subtree: true })
  pw.capCut = null
  pw.paginate(true)
  const filled = watch.takeRecords().filter(r => r.addedNodes.length && r.target.matches('.pw-pane-cols'))
  watch.disconnect()
  return filled.length
}
const fills = count()
await still()
const once = shape()

// בלי הזיכרון: כל ניסיון נמדד מחדש
const own = pw.onePage
pw.onePage = function (ctx, state) {
  for (const c of ctx.exactCopies || []) c.key = ''
  return own.call(this, ctx, state)
}
const all = count()
await still()
delete pw.onePage
o.fewer = (fills > 20 && fills < all) || [fills, all]
o.same = shape() === once

// עמוד שגלש מעט: הוא מתקצר כבר בחישוב הזה
const k = 6,
  key = startKey(pw.pages[k - 1]),
  size = () => pw.pages[k].brk.pos * 1000 + pw.pages[k].est,
  was = size(),
  cap = pw.capCut.get(key)
let low = cap
for (; low < cap + 40; low += 0.5) {
  pw.capCut.set(key, low + 0.5)
  pw.redo = { first: k, last: k, keys: new Set() }
  pw.capFix = true
  pw.paginate()
  if (size() < was) break
}
await still()
pw.capCut.set(key, low - 1)
pw.redo = { first: k, last: k, keys: new Set() }
pw.capFix = true
pw.paginate()
const back = size() === was
pw.capCut.set(key, low - 0.5)
pw.redo = { first: k, last: k, keys: new Set([key]) }
pw.capFix = true
pw.paginate()
o.shorter = [back, size() < was]
await still()
o.errors = app.errors.length
return o
