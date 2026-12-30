// עיצוב תווים כמו ב־Word: מברשת העיצוב (גם נעולה, וגם בלחיצה על מילה), הגדלת גופן לכל קטע בנפרד, חמש צורות הרישיות,
// ניקוי עיצוב לתווים ולפסקה, קיצורים של צעד אחד, וצבעי המרקר בייצוא ל־Word ובחזרה
const { app } = await import('ky/src/ctx.js')
const { runCommand, handleKey, commands } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { newId } = await import('ky/src/util.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { zipParts, readDocx } = await import('ky/src/io/docx.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const F = await import('ky/src/io/fileops.js')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const w = (ms = 60) => new Promise(r => setTimeout(r, ms))
const N = S.nodes,
  M = S.marks,
  o = {}
const T = (text, ...marks) => S.text(text, marks)
const P = (attrs, ...kids) => N.paragraph.create({ id: newId(), ...attrs }, kids)
const open = async (...blocks) => {
  F.addTab(F.makeTab(N.doc.create(null, blocks), applyNewDocLayout(newDocMeta('עיצוב'))))
  await w(400)
}
// n – הפסקה; a, b – מקומות בתוכה
const at = (n, a) => {
  let pos = 1
  for (let i = 0; i < n; i++) pos += app.view.state.doc.child(i).nodeSize
  return pos + a
}
const select = (n, a, b = a) => {
  const v = app.view
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at(n, a), at(n, b))))
}
const mark = m => [m.type, ...Object.values(m.attrs || {}).filter(x => x != null)].join(':')
const runs = n =>
  (app.view.state.doc.child(n).content.toJSON() || []).map(x => [x.text, ...(x.marks || []).map(mark).sort()].join(' '))
const attrs = n =>
  Object.fromEntries(
    Object.entries(app.view.state.doc.child(n).attrs).filter(([k, v]) => v != null && !['id', 'wl'].includes(k))
  )
const stored = () => app.view.state.storedMarks?.map(m => mark(m.toJSON())) ?? null
const key = (key, code, mods = {}) =>
  handleKey(
    app.view,
    new KeyboardEvent('keydown', { key, code, keyCode: key.charCodeAt(0), ctrlKey: true, cancelable: true, ...mods })
  )
const release = () => app.view.dom.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))

// ----- מברשת העיצוב -----
const look = { align: 'center', lineMin: 22, ctxSpace: true, keepNext: true, widow: false, outline: 2, spaceBefore: 8 }
const sample = () => [
  P(look, T('רגיל '), T('מודגש', M.bold.create(), M.color.create({ color: '#8a1c1c' }))),
  P({}, T('אחת שתיים שלוש')),
  P({}, T('ארבע חמש')),
  N.heading.create({ id: newId(), level: 2, spaceAfter: 11 }, T('כותרת')),
  P({}, T('שש'))
]
await open(...sample())
select(0, 6, 11) // המילה המודגשת אחרי טקסט רגיל
runCommand('format_painter')
o.on = [app.painterOn, commands.get('format_painter').active()]
select(1, 6) // לחיצה בתוך מילה, בלי בחירה
release()
await w()
o.word = [runs(1), attrs(1), app.painterOn]
undo(app.view.state, app.view.dispatch)
o.undone = [runs(1), attrs(1)]
// המקור הוא סמן בלי בחירה: גם עיצוב הפסקה
select(0, 8)
runCommand('format_copy')
select(1, 6)
runCommand('format_paste')
o.paragraph = [runs(1), attrs(1)]
undo(app.view.state, app.view.dispatch)
// נעולה: כמה מקומות, עד Esc
await w(50)
select(0, 6, 11)
document.querySelector('.ribbon [data-cmd=format_painter]').click()
document.querySelector('.ribbon [data-cmd=format_painter]').click()
document.querySelector('.ribbon [data-cmd=format_painter]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
select(1, 0, 3)
release()
await w()
select(2, 0, 4)
release()
await w()
o.locked = [runs(1), runs(2), app.painterOn, attrs(2)]
document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
o.escaped = app.painterOn
// כותרת לפסקה שסומנה כולה; לחיצה על מילה לא הופכת אותה לכותרת
await open(...sample())
select(3, 2)
runCommand('format_copy')
select(1, 6)
runCommand('format_paste')
o.fromHeading = [app.view.state.doc.child(1).type.name]
select(4, 0, 2)
runCommand('format_paste')
o.fromHeading.push(app.view.state.doc.child(4).type.name, attrs(4).level, attrs(4).spaceAfter)

// ----- הגדלה והקטנה: כל קטע מהגודל שלו -----
const size = pt => M.size.create({ pt })
await open(
  P({}, T('בלי '), T('שמונה ', size(8)), T('עשרים', size(20))),
  P({ size: 16 }, T('פסקה')),
  N.heading.create({ id: newId(), level: 1 }, T('כותרת'))
)
const v = app.view
const all = () =>
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1, v.state.doc.content.size - 1)))
o.styles = [app.meta.styles.para.body.size, app.meta.styles.heading[1].size]
all()
runCommand('font_grow')
o.grow = [runs(0), runs(1), runs(2)]
runCommand('font_shrink')
runCommand('font_shrink')
o.shrink = [runs(0), runs(1), runs(2)]
select(1, 4)
runCommand('font_grow')
o.growTyping = stored()

// ----- רישיות -----
const english = "hELLO big world. it's café ÉCOLE! שלום new"
await open(P({}, T(english.slice(0, 8)), T(english.slice(8), M.italic.create())))
const cases = {}
for (const mode of ['sentence', 'lower', 'upper', 'title', 'swap']) {
  select(0, 0, english.length)
  runCommand('case_' + mode)
  cases[mode] = app.view.state.doc.child(0).textContent
  if (mode === 'upper') o.caseRuns = [runs(0), app.view.state.selection.from, app.view.state.selection.to]
}
o.cases = cases
select(0, 0, english.length)
runCommand('case_lower')
o.cycle = []
for (let i = 0; i < 3; i++) {
  key('F3', 'F3', { ctrlKey: false, shiftKey: true, keyCode: 114 })
  o.cycle.push(app.view.state.doc.child(0).textContent)
}
select(0, 8) // בלי בחירה – המילה שבסמן
runCommand('case_upper')
o.caseWord = app.view.state.doc.child(0).textContent.slice(0, 16)

// ----- ניקוי עיצוב -----
const link = M.link.create({ href: 'https://example.com' })
const styled = () =>
  P(
    { ...look, style: 'source', dir: 'rtl', border: 'box', keepTogether: true },
    T('אחת ', M.bold.create()),
    T('שתיים', size(20), link)
  )
await open(styled(), P({}))
select(0, 0, 9)
key(' ', 'Space')
o.ctrlSpace = [runs(0), Object.keys(attrs(0)).sort()]
key('q', 'KeyQ')
o.ctrlQ = attrs(0)
await open(styled(), P({}))
select(0, 0, 9)
document.querySelector('.ribbon [data-cmd=clear_format]').click()
o.clearAll = [runs(0), attrs(0)]
undo(app.view.state, app.view.dispatch)
o.clearUndo = runs(0)
// בלי בחירה: המילה שבסמן, ובסוף הטקסט – ההקלדה הבאה
await open(P({}, T('אחת שתיים', M.bold.create())))
select(0, 5)
runCommand('clear_chars')
o.clearWord = runs(0)
await open(P({}, T('אחת', M.bold.create())))
select(0, 3)
runCommand('clear_chars')
o.clearTyping = stored()
app.view.dispatch(app.view.state.tr.insertText('ב'))
o.typed = runs(0)

// ----- צעד אחד -----
await open(P({}, T('some words')))
select(0, 0, 4)
o.keys = {}
for (const [letter, name] of [
  ['D', 'קו כפול'],
  ['K', 'רישיות קטנות'],
  ['A', 'רישיות'],
  ['H', 'מוסתר']
]) {
  key(letter, 'Key' + letter, { shiftKey: true })
  o.keys[name] = [runs(0)[0]]
  const dom = app.view.dom.querySelector('u, [data-caps], .ky-hidden')
  if (letter !== 'H') {
    const s = getComputedStyle(dom)
    o.keys[name].push(s.textDecorationStyle, s.textTransform, s.fontVariantCaps)
  }
  key(letter, 'Key' + letter, { shiftKey: true })
  o.keys[name].push(runs(0)[0])
}

// ----- צבעי המרקר והטקסט ב־Word -----
const back = [
  '#ffe94d',
  '#fff2a8',
  '#ffd6a5',
  '#cdeccd',
  '#cfe3f7',
  '#f3d1f0',
  '#e8e0d0',
  '#c4cdf0',
  '#123456',
  'rgb(1, 2, 3)'
]
const fore = ['#8a1c1c', 'rgb(138, 28, 28)']
await open(
  ...back.map(color => P({}, T('רקע', M.highlight.create({ color })))),
  ...fore.map(color => P({}, T('צבע', M.color.create({ color }))))
)
const bytes = await exportDOCX(app.view.state.doc, app.meta).blob.arrayBuffer()
const xml = await zipParts(bytes)('word/document.xml')
const tag = name => [...xml.getElementsByTagNameNS('*', name)].filter(n => n.parentNode.localName === 'rPr')
o.highlight = tag('highlight').map(n => n.getAttribute('w:val'))
o.shade = tag('shd').map(n => [n.getAttribute('w:val'), n.getAttribute('w:fill')].join(' '))
o.color = tag('color').map(n => n.getAttribute('w:val'))
o.order = [...tag('shd')[0].parentNode.children].map(n => n.localName)
const read = (await readDocx(bytes)).doc
const colorsOf = doc => {
  const out = []
  doc.descendants(n => {
    for (const m of n.marks) if (m.attrs.color) out.push(m.attrs.color)
  })
  return out
}
o.imported = colorsOf(read)
o.reopened = colorsOf(parseFile(JSON.stringify(serializeTab(app.tab, app.view.state))).doc).length
return o
