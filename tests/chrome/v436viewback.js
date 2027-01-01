// יציאה מפריסת ההדפסה לתצוגה רציפה וחזרה: כשדבר לא השתנה העמודים חוזרים כמו שהיו, בלי חישוב. אחרי שינוי הם מחושבים מחדש
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { editorHooks } = await import('ky/src/ctx/editor.js')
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
// הגבולות, והמקום של כל גבול ושל כל ביאור על הדף
const shape = () => {
  const top = pw.paper.getBoundingClientRect().top,
    at = e => Math.round((e.getBoundingClientRect().top - top) * 2) / 2
  return JSON.stringify([
    pw.pages.map(p => [p.brk?.kind, p.brk?.pos, p.pads]),
    pw.pages.slice(0, -1).map(p => at(pw.pageEls.get(p.uid).gap)),
    [...pw.paper.querySelectorAll('.pw-row')].map(at)
  ])
}
const flow = () => app.ui.writeLayout('flow'),
  pages = async () => {
    app.ui.writeLayout('pages')
    const { kept = false } = pw.lastInfo
    await still()
    return kept
  }
// מצב שחזר, ולידו אותו מצב בחישוב מלא
const compare = async () => {
  const back = shape()
  pw.paginate(true)
  await still()
  return back === shape()
}
const type = at => app.view.dispatch(app.view.state.tr.insertText('תוספת של כמה מילים בתחילת הפסקה ', at))

for (const columns of [2, 1]) {
  const r = (o['columns' + columns] = {})
  meta.layout.body.columns = columns
  editorHooks.metaChanged()
  await settle(300)
  await still()
  r.pages = pw.pages.length > 10 || pw.pages.length
  const before = shape()
  flow()
  r.left = pw.pages.length
  r.unchanged = [await pages(), before === shape(), await compare()]

  // הקלדה אחרי החזרה ממשיכה מהעמודים שחזרו
  flow()
  await pages()
  type(1)
  await settle(600)
  await still()
  r.typed = [pw.lastInfo.full, await compare()]

  // שינוי בתצוגה הרציפה
  flow()
  type(1)
  r.edited = [await pages(), await compare()]

  // שינוי של גודל התצוגה בתצוגה הרציפה
  flow()
  app.prefs.zoom = 1.3
  app.ui.applyLayout()
  await settle(100)
  r.zoomed = [await pages(), await compare()]
  app.prefs.zoom = 1
  app.ui.applyLayout()
  await settle(600)
  await still()

  // שינוי בהגדרות בתצוגה הרציפה
  flow()
  meta.layout.page.bottom += 10
  editorHooks.metaChanged()
  r.margins = [await pages(), await compare()]
}
o.errors = app.errors.length
return o
