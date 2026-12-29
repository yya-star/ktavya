// תצוגת דפים בחיבור גדול: אחרי הקשה מוחלפים רק עותקים שהשתנו של ביאורים שנחתכו בין עמודים, והמעבר לדפים מתעמד פעם אחת
const { app } = await import('ky/src/ctx.js')
const { services } = await import('ky/src/ctx/services.js')
const F = await import('ky/src/io/fileops.js')
const { sampleDoc } = await import('ky/src/doc/sample.js')
const { schema } = await import('ky/src/doc/schema.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const pw = services.pageWrite
const o = {}

const open = async (paras, noteWords, bodyWords, font) => {
  const d = sampleDoc()
  if (font) d.meta.styles.para.note = { ...d.meta.styles.para.body, font }
  const list = Array.from({ length: paras }, (_, i) =>
    N.paragraph.create({ id: 'p' + i }, [
      schema.text('פסקה ' + (i + 1) + ' ' + 'מילים בגוף החיבור '.repeat(bodyWords)),
      N.note.create({ id: 'n' + i, sys: 's1' }, schema.text('ביאור ' + 'מילים בביאור הזה '.repeat(noteWords))),
      schema.text(' סוף.')
    ])
  )
  F.addTab(F.makeTab(d.doc.type.create(d.doc.attrs, list), d.meta))
  await wait(300)
}
const settled = async () => {
  for (let i = 0, last = -1; i < 60; i++) {
    await wait(700)
    if (pw.pages.length && last === runs) return
    last = runs
  }
}
let runs = 0
app.on('pagewrite', () => runs++)

// המעבר לדפים: גופן שעוד לא נטען לא גורם לעימוד שני
app.ui.setView('write')
app.ui.writeLayout('flow', { ask: true })
await open(130, 60, 40, 'David Libre')
runs = 0
const flowBefore = app.prefs.writeLayout
const david = () => [...document.fonts].filter(f => /David Libre/.test(f.family)).every(f => f.status === 'loaded')
const fontBefore = david()
app.ui.writeLayout('pages')
await settled()
o.start = [flowBefore, fontBefore]
o.bigDoc = app.view.state.doc.content.size > 100000
o.fullRuns = runs
o.fontLoaded = david()

// ביאורים שנחתכו בין עמודים
await open(14, 300, 12)
app.ui.writeLayout('pages')
await settled()
const clones = () => [...pw.paper.querySelectorAll('.pw-clone')]
// כל עותק זהה לשורה עצמה, מוזזת לחלק שלו
const correct = () =>
  clones().every(c => {
    const row = pw.rows.get(c.dataset.nid)
    return c.isEqualNode(pw.cloneRow(row, +c.parentElement.dataset.from))
  })
const type = async (pos, text) => {
  app.view.dispatch(app.view.state.tr.insertText(text, pos))
  await settled()
}
o.split = clones().length > 4 && correct()
let before = clones()
await type(3, 'א')
o.keptAfterKey = clones().length === before.length && before.every(c => c.isConnected)
o.correctAfterKey = correct()

// עריכה בתוך ביאור שנחתך: העותק שלו מתעדכן, ושל העמודים שלפניו נשאר
const id = clones().at(-1).dataset.nid
before = clones().filter(c => +c.dataset.nid.slice(1) < +id.slice(1) - 3)
pw.focusNote(id, 'start')
const inner = pw.live.innerView
inner.dispatch(inner.state.tr.insertText('תוספת ', 1))
await settled()
const mine = () => clones().filter(c => c.dataset.nid === id)
o.editShown = mine().length > 0 && mine().every(c => c.textContent.includes('תוספת'))
o.othersKept = before.length > 2 && before.every(c => c.isConnected)
o.sameText = clones().every(c => c.textContent === pw.rows.get(c.dataset.nid).el.textContent)
o.stillFocused = pw.live?.innerView === inner && inner.hasFocus()
pw.unmount()
await type(3, 'ב')
o.closedCorrect = correct() && mine().every(c => c.textContent.includes('תוספת') && !c.classList.contains('live'))

// ביאור חדש בהתחלה: המספור שבעותקים מתעדכן
const label = c => c.querySelector('.pw-lab').textContent
const was = mine().map(label)
app.view.dispatch(app.view.state.tr.insert(3, N.note.create({ id: 'new', sys: 's1' }, schema.text('חדש'))))
await settled()
o.renumbered = mine().length > 0 && label(mine()[0]) !== was[0] && correct()
o.errors = app.errors.length
return o
