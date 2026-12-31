// העתקה והדבקה בלי איבוד עיצוב: כל מאפייני הפסקה, הרשימה והטבלה, המרקר והצבעים. גם: צורות ההדבקה מהתפריט,
// הדבקה מיוחדת, ברירת המחדל להדבקה והיסטוריית ההעתקות
const { app } = await import('ky/src/ctx.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { newId } = await import('ky/src/util.js')
const { dispatchPaste } = await import('ky/src/editor/clipread.js')
const { clipHistory, clearClips } = await import('ky/src/editor/cliphistory.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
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
  F.addTab(F.makeTab(N.doc.create(null, blocks), applyNewDocLayout(newDocMeta('העתקה'))))
  await w(400)
}
const select = (from, to = from) => {
  const v = app.view
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, from, to)))
}
const last = () => app.view.state.doc.content.size - 1
// העתקה כמו Ctrl+C: האירוע עובר דרך העורך, שכותב ללוח
const copy = (from, to) => {
  select(from, to)
  const clipboardData = new DataTransfer()
  app.view.dom.dispatchEvent(new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }))
  return { html: clipboardData.getData('text/html'), text: clipboardData.getData('text/plain') }
}
const clean = json =>
  JSON.stringify(json, (key, value) => (key === 'id' || key === 'wl' ? undefined : value === null ? undefined : value))
const blocks = (from = 0, to) => app.view.state.doc.content.toJSON().slice(from, to).map(clean)
const marks = node => (node.marks || []).map(m => [m.type, ...Object.values(m.attrs || {})].join(':')).sort()
const runs = n =>
  app.view.state.doc
    .child(n)
    .content.toJSON()
    .map(x => [x.text, ...marks(x)])

// ----- כל המאפיינים -----
const para = {
  style: 'source',
  align: 'left',
  lastCenter: false,
  indent2: false,
  lead: 2,
  leadEnd: '.',
  dropcap: 2,
  capLook: 'box',
  ending: 'goblet',
  numbered: false,
  indent: 1.5,
  firstIndent: -1,
  spaceBefore: 7,
  spaceAfter: 9,
  lineHeight: 1.4,
  lineExact: 21,
  keepNext: true,
  font: 'David',
  size: 17,
  dir: 'ltr',
  breakBefore: 'lock',
  keepTogether: true,
  nudge: 1,
  track: -8,
  wordSpace: 120,
  indentEnd: 2,
  border: 'topbottom',
  borderColor: '#224466',
  edges: 'right=double,1.5,#224466,4',
  noLineNum: true,
  shade: '#ddeeff',
  tabs: '40:start:none;120:end:dot',
  lineMin: 19,
  ctxSpace: false,
  widow: false,
  mirror: true,
  outline: 3,
  cols: 2
}
const known = Object.keys(N.paragraph.spec.attrs)
o.notCovered = known.filter(k => !(k in para)) // מזהה, מספור של Word, שינוי במעקב (מועתק הנוסח הסופי), ופריט בתא (v394cells)
const cell = (attrs, text) => N.table_cell.create(attrs, P({ align: 'center' }, T(text)))
await open(
  P(para, T('פסקה', M.highlight.create({ color: '#cdeccd' })), T(' צבועה', M.color.create({ color: '#8a1c1c' }))),
  N.heading.create({ id: newId(), level: 2, deco: 'frame', numbered: false, spaceBefore: 30 }, T('כותרת')),
  N.ordered_list.create({ id: newId(), order: 4, kind: 'decimal', cont: true }, [
    N.list_item.create(null, P({ spaceAfter: 3 }, T('פריט')))
  ]),
  N.table.create({ borders: 'horiz', align: 'center' }, [
    N.table_row.create(null, [
      cell({ background: '#ffeecc', valign: 'middle', colwidth: [120] }, 'א'),
      cell({ colwidth: [90] }, 'ב')
    ])
  ]),
  P({ align: 'right', lineMin: 24 }, T('סוף')),
  P({})
)
const source = blocks(0, 5)
const clip = copy(1, last() - 2)
o.html = {
  // מה שתוכנה אחרת רואה: אותו HTML, ועליו תוספת אחת שהיא מתעלמת ממנה
  align: /text-align:\s*left/.test(clip.html),
  mark: clip.html.match(/<mark[^>]*>/)?.[0],
  screen: app.view.dom.querySelectorAll('[data-ky]').length
}
select(last())
dispatchPaste(app.view, clip)
o.same = blocks(5).map((x, i) => x === source[i] || [source[i], x])
o.rendered = [0, 5].map(i => {
  const p = app.view.dom.children[i],
    s = getComputedStyle(p)
  return [s.textAlign, s.fontSize, s.lineHeight, s.marginTop, s.backgroundColor, s.borderTopStyle, s.direction].join()
})
o.renderedSame = o.rendered[0] === o.rendered[1]
delete o.rendered
const twice = app.view.state.doc.childCount
undo(app.view.state, app.view.dispatch)
o.undo = [twice, app.view.state.doc.childCount]
const back = parseFile(JSON.stringify(serializeTab(app.tab, app.view.state)))
o.reopen = back.doc.content.toJSON().slice(0, 5).map(clean).join() === source.join()

// ----- פסקה ראשונה בפסקה ריקה, וחלק מפסקה -----
await open(P({ align: 'center', size: 20 }, T('שורה שלמה')), P({ align: 'left' }))
const [whole, part] = [copy(1, 10), copy(1, 5)]
select(last())
dispatchPaste(app.view, part)
o.part = blocks(1)
undo(app.view.state, app.view.dispatch)
copy(1, 10)
select(last())
dispatchPaste(app.view, whole)
o.whole = blocks(1)

// ----- צבעים: מהדפדפן מגיע rgb -----
await open(P({}))
dispatchPaste(app.view, {
  html: '<p data-pm-slice="1 1 []">א<span style="color: rgb(138, 28, 28)">ב</span><span style="color: red">ג</span><span style="color: inherit">ד</span><mark style="background: rgb(207, 227, 247)">ה</mark></p>',
  text: 'אבגדה'
})
o.colors = runs(0)
// מאפיין שמוסיף כללי CSS, או שאינו מוכר, לא נכנס
await open(P({}))
dispatchPaste(app.view, {
  html:
    '<p data-pm-slice="0 0 []" data-ky=\'["paragraph",{"align":"left;background:url(//x)","indent":2,"zzz":1}]\'>א</p>' +
    '<p data-ky="{bad">ב</p><p data-ky=\'["heading",{"level":3}]\'>ג</p>',
  text: 'א'
})
o.hostile = blocks()

// ----- תפריט ההדבקה: הלוח נקרא דרך navigator.clipboard -----
const item = (html, text, image) => {
  const parts = { 'text/html': html, 'text/plain': text, 'image/png': image }
  const types = Object.keys(parts).filter(t => parts[t])
  return {
    types,
    getType: async t => (parts[t] instanceof Blob ? parts[t] : new Blob([parts[t]], { type: t }))
  }
}
let onClipboard = []
let blocked = false
Object.defineProperty(navigator, 'clipboard', {
  configurable: true,
  value: {
    async read() {
      if (blocked) throw new DOMException('no', 'NotAllowedError')
      return onClipboard
    },
    async readText() {
      throw new DOMException('no', 'NotAllowedError')
    }
  }
})
const outside =
  '<p style="text-align:center"><b style="font-size:20pt;color:#112233;background:#ffdd00">חוץ</b></p><p>שני</p>'
onClipboard = [item(outside, 'חוץ\nשני')]
const looks = () =>
  app.view.state.doc.content
    .toJSON()
    .map(n => [n.type, n.attrs.align || '-', ...(n.content || []).flatMap(x => [x.text, ...marks(x)])].join(' '))
const press = async id => {
  await open(P({ align: 'right' }))
  await commands.get(id).run()
  await w()
  return looks()
}
o.modes = {}
for (const id of ['paste', 'paste_keep', 'paste_match', 'paste_text']) o.modes[id] = await press(id)
// אחרי ההדבקה אפשר להחליף צורה, וההחלפה היא צעד ביטול משלה
await w(600)
document.querySelector('.paste-opt').click()
await w()
o.popup = [...document.querySelectorAll('.menu .mi')].map(x => x.textContent.trim())
;[...document.querySelectorAll('.menu .mi')].find(x => x.textContent.includes('שמירת עיצוב המקור')).click()
await w()
o.switched = looks()
undo(app.view.state, app.view.dispatch)
o.switchedBack = looks()
// טקסט בלבד מקבל את העיצוב שבסמן
await open(P({}, T('מודגש', M.bold.create())))
select(4)
await commands.get('paste_text').run()
o.textLook = [runs(0), app.view.state.doc.childCount]
// בתוך ביאור, ובתוך תא
await open(P({}, T('גוף')), N.table.create(null, N.table_row.create(null, cell({}, 'א'))), P({}))
select(3)
runCommand('note:' + app.meta.systems.find(s => s.role === 'foot').id)
await w(300)
await commands.get('paste_keep').run()
await w()
let note = null
app.view.state.doc.descendants(n => {
  if (n.type.name === 'note') note = n
})
o.note = [note?.content.toJSON().map(x => x.text || x.type), note?.firstChild ? marks(note.firstChild.toJSON()) : null]
let at = 0
app.view.state.doc.descendants((n, pos) => {
  if (n.type.name === 'table_cell') at = pos + 3
})
app.view.focus()
select(at)
await commands.get('paste_match').run()
o.cell = app.view.state.doc.child(1).textContent
// לוח חסום, ולוח ריק
const toasts = () => [...document.querySelectorAll('.toast')].map(x => x.firstChild.textContent)
blocked = true
await commands.get('paste_keep').run()
blocked = false
onClipboard = []
await commands.get('paste').run()
o.toasts = toasts().slice(-2)

// ----- הדבקה מיוחדת: רק מה שיש בלוח -----
const canvas = document.createElement('canvas')
canvas.width = canvas.height = 4
const png = await new Promise(r => canvas.toBlob(r))
const special = async (clipboard, pick) => {
  onClipboard = [clipboard]
  await open(P({}))
  runCommand('paste_special')
  await w(500)
  const dlg = document.querySelector('.dlg')
  const names = [...dlg.querySelectorAll('.paste-formats label')].map(x => x.textContent)
  dlg.querySelectorAll('.paste-formats input')[pick].click()
  const preview = dlg.querySelector('.paste-prev').textContent || dlg.querySelector('.paste-prev img')?.alt
  dlg.querySelector('.btn.pri').click()
  await w(400)
  return { names, preview, doc: looks() }
}
o.special = [
  await special(item(outside, 'חוץ\nשני', png), 1),
  await special(item('', 'רק טקסט'), 0),
  await special(item('<img src="x.png">', '', png), 2)
]

// ----- ברירת המחדל להדבקה -----
await open(P({}))
runCommand('paste_default')
await w(300)
const dlg = document.querySelector('.dlg'),
  pick = dlg.querySelector('select')
o.defaults = [...pick.options].map(x => x.textContent)
pick.value = 'text'
pick.dispatchEvent(new Event('change'))
dlg.querySelector('.btn.pri').click()
await w(100)
onClipboard = [item(outside, 'חוץ')]
o.defaultHere = app.meta.settings.pasteMode
await commands.get('paste').run()
o.defaultPasted = looks()
o.defaultNext = await press('paste')
o.savedPref = JSON.parse(localStorage.getItem('ktav-studio-prefs') || '{}').pasteMode

// ----- היסטוריית ההעתקות -----
clearClips()
await open(P({ align: 'center' }, T('ראשון', M.bold.create())), P({}, T('שני')), P({}))
copy(1, 6)
copy(8, 11)
copy(8, 11)
runCommand('clip_history')
await w(400)
const list = () => [...document.querySelectorAll('.clip-text')]
o.clips = list().map(x => x.textContent)
select(last())
list()[1].click()
await w()
o.clipIn = looks()
// 24 לכל היותר, החדש ראשון
await open(P({}, T('אבגדהוזחטיכלמנסעפצקרשתםןץףך')), P({}))
for (let i = 1; i <= 27; i++) copy(1, 1 + i)
await w()
o.limit = [clipHistory().length, list().length, clipHistory()[0].text.length]
document.querySelector('.clip-x').click()
await w()
o.removed = list().length
// לא נשמר בשום מקום
o.memoryOnly = !Object.values(localStorage).some(x => String(x).includes('אבגדהוזחטיכ'))
;[...document.querySelectorAll('.ol-tools button')].find(x => x.textContent === 'ניקוי הרשימה').click()
await w()
o.cleared = [list().length, document.querySelector('.ol-empty')?.textContent]
return o
