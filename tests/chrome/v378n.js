// ביאור מסוג אחר בתוך ביאור (הרחבה בתוך ביאור ולהפך): בכתיבה, בדפי הכתיבה, בשני מנועי העימוד ובכיבוי המתג; וגופן הכותרת בהגדרות
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta, switchTemplate } = await import('ky/src/doc/model.js')
const { runCommand } = await import('ky/src/commands.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { TextSelection } = await import('prosemirror-state')
const F = await import('ky/src/io/fileops.js')
const N = await import('ky/src/editor/notes.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
app.prefs.noteInNote = 'on'
const fresh = async change => {
  const meta = newDocMeta('ב')
  switchTemplate(meta, 'mb')
  change?.(meta)
  const P = i => S.nodes.paragraph.create({ id: 'p' + i }, S.text('טקסט לדוגמה בגוף החיבור '.repeat(6)))
  F.addTab(F.makeTab(S.nodes.doc.create(null, [P(1), P(2), P(3)]), meta))
  await wait(700)
  app.view.focus()
  app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, 20)))
}
const type = text => app.activeView().dispatch(app.activeView().state.tr.insertText(text))
// סוג הביאור, הטקסט שלו בלי הביאורים שבתוכו, ומה שבתוכו
const tree = node => {
  const list = []
  node.forEach(n => {
    if (n.type.name !== 'note') return list.push(...tree(n))
    let own = ''
    n.forEach(c => (own += c.isText ? c.text : ''))
    list.push([n.attrs.sys, own, ...tree(n)])
  })
  return list
}
const write = async (outer, inner) => {
  runCommand('note:' + outer)
  await wait(350)
  type('ביאור חיצון')
  runCommand('note:' + inner)
  await wait(350)
  type('ביאור מקונן')
  await wait(200)
}
for (const [name, layout] of [
  ['flow', 'flow'],
  ['pages', 'pages']
]) {
  app.ui.writeLayout?.(layout)
  await wait(300)
  const r = (o[name] = {})
  for (const [a, b] of [
    ['s1', 's2'],
    ['s2', 's1']
  ]) {
    await fresh()
    await write(a, b)
    r[a + b] = tree(app.view.state.doc)
  }
  // Esc מחזיר לביאור החיצון, ועוד אחד – לגוף
  N.closeNote(app.activeInner)
  await wait(400)
  r.back = app.activeInner?.node.attrs.sys
  type(' והמשך')
  r.after = tree(app.view.state.doc)[0][1]
  N.closeNote(app.activeInner)
  await wait(300)
  r.body = !app.activeInner
  if (layout === 'pages') {
    await wait(1200)
    // לכל ביאור שורה במדור שלו
    const rows = () =>
      [...document.querySelectorAll('.pw-txt')].map(e => e.textContent.replace(/[^\u05d0-\u05ea ]/g, '').trim())
    r.rows = rows().filter(t => t.includes('ביאור')).length
    // עריכה מתוך השורה של הביאור המקונן, וחזרה לביאור החיצון
    const inner = []
    app.view.state.doc.descendants(n => {
      if (n.type.name === 'note') inner.push(n.attrs.id)
    })
    app.pageWrite.focusNote(inner[1])
    await wait(200)
    type(' מהשורה')
    r.edited = tree(app.view.state.doc)[0][2]?.[1]
    N.closeNote(app.activeInner)
    await wait(300)
    r.parent = app.activeInner?.node.attrs.id === inner[0]
    app.view.state.doc.check()
    N.closeNote(app.activeInner)
  }
}
// שני מנועי העימוד: ציון בתוך הביאור החיצון, והתוכן במדור של הסוג שלו
await fresh()
await write('s1', 's2')
const box = document.createElement('div'),
  host = document.createElement('div')
box.style.cssText = host.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(box, host)
for (const engine of ['book', 'lines']) {
  app.prefs.layoutEngine = engine
  const { pages, engine: used } = await layoutDocument(app.view.state.doc, app.meta, box, host)
  const lanes = [...pages[0].querySelectorAll('.flow-pair > *')].map(e => e.textContent)
  o['layout_' + engine] = [
    engine === 'lines' ? used === 'lines' : used !== 'lines',
    lanes.map(t => [t.includes('ביאור חיצון'), t.includes('ביאור מקונן')])
  ]
}
app.prefs.layoutEngine = 'book'
box.remove()
host.remove()
// המתג כבוי: הקיצור של סוג אחר חוזר לגוף, כמו קודם
app.prefs.noteInNote = 'off'
await fresh()
runCommand('note:s1')
await wait(350)
type('ביאור')
runCommand('note:s2')
await wait(350)
o.off = [tree(app.view.state.doc), !app.activeInner]
delete app.prefs.noteInNote
// גופן הכותרת העליונה: בהגדרות › עימוד ומדורים
runCommand('settings')
await wait(500)
;[...document.querySelectorAll('.dlg button, .dlg [role=tab], .modal button')]
  .find(b => b.textContent.trim() === 'עימוד ומדורים')
  ?.click()
await wait(400)
const label = [...document.querySelectorAll('label, .frm > *')].find(
  e => e.textContent.trim() === 'גופן הכותרת ומספר העמוד'
)
o.fontRow = !!label
return o
