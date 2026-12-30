// חשיפת עיצוב בחלונית המאפיינים, בחירת טקסט בעיצוב דומה, רשימת האובייקטים, והעתקת סגנונות מחיבור פתוח ומקובץ רושם
const { app } = await import('ky/src/ctx.js')
const { runCommand, setMarkAttr, shortcutMap } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { serializeTab } = await import('ky/src/io/storage.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await wait(500)
let v = app.view
const o = {}
const mark = (name, attrs) => S.marks[name].create(attrs)
const T = (text, ...marks) => S.text(text, marks)
const P = (content, attrs = {}) => S.nodes.paragraph.create({ id: newId(), ...attrs }, content)
const red = () => [mark('color', { color: '#ff0000' }), mark('size', { pt: 14 })]
const cell = text => S.nodes.table_cell.create(null, P(T(text)))
const GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs='
const note = S.nodes.note.create({ id: newId(), sys: 's1' }, [T('תוכן '), T('אדום', ...red())])
v.dispatch(
  v.state.tr.replaceWith(0, v.state.doc.content.size, [
    P([T('רגיל '), T('אדום גדול', ...red()), T(' רגיל'), note], { align: 'center', indent: 2, shade: '#fff1b8' }),
    P([T('אדום גדול', ...red()), T('ומודגש', ...red(), mark('bold'))]),
    // אותו מראה, אבל מהסגנון ולא מעיצוב ישיר
    P([T('כמו אדום גדול')], { style: 'ured' }),
    S.nodes.table.create(null, [S.nodes.table_row.create(null, [cell('תא ראשון'), cell('תא שני')])]),
    S.nodes.image.create({ id: newId(), src: GIF, width: 30, caption: 'תרשים המבנה' }),
    P([T('סוף')])
  ])
)
app.meta.styles.para.ured = { ...app.meta.styles.para.body, name: 'אדום', color: '#ff0000', size: 14 }
app.metaChanged()
await wait(300)
const find = text => {
  let at = null
  v.state.doc.descendants((n, p) => {
    if (at == null && n.isText && n.text.includes(text)) at = p + n.text.indexOf(text)
  })
  return at
}
const caret = (text, off = 1) =>
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, find(text) + off)))
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const press = label => [...dlg().querySelectorAll('button')].find(b => b.textContent.trim() === label).click()

// ---- חשיפת עיצוב ----
o.key = shortcutMap()['Shift-F1']
caret('אדום גדול')
runCommand('format_reveal')
await wait(250)
const origins = () => ({
  style: document.querySelector('[data-origin-part=style] b')?.textContent,
  direct: [...document.querySelectorAll('.fo-part li')].map(li => {
    const color = li.querySelector('.fo-color')?.title
    return [
      li.dataset.origin,
      li.querySelector('span').textContent,
      color || li.querySelector('b')?.textContent || ''
    ].join('|')
  })
})
o.reveal = origins()
const reset = key => document.querySelector(`.fo-part [data-origin=${key}] button`).click()
reset('indent')
await wait(200)
reset('color')
await wait(200)
o.afterReset = [
  origins().direct.map(x => x.split('|')[0]),
  v.state.doc
    .child(0)
    .child(1)
    .marks.map(m => m.type.name),
  // הטקסט האדום של הפסקה הבאה לא השתנה
  v.state.doc.child(1).firstChild.marks.map(m => m.type.name)
]
runCommand('undo')
runCommand('undo')
caret('סוף')
await wait(250)
o.plain = [
  origins().style,
  origins().direct.length,
  document.querySelectorAll('[data-origin-part=direct] .hint').length
]
caret('כמו אדום')
await wait(250)
o.fromStyle = origins()

// ---- בחירת טקסט בעיצוב דומה: לפי המראה, לא לפי הדרך שבה נקבע ----
caret('אדום גדול')
runCommand('select_similar')
const picked = () => v.state.selection.ranges.map(r => v.state.doc.textBetween(r.$from.pos, r.$to.pos))
o.similar = picked()
setMarkAttr(S.marks.color, { color: '#1d4e89' })
const colorOf = text => v.state.doc.nodeAt(find(text)).marks.find(m => m.type.name === 'color')?.attrs.color ?? null
o.painted = [colorOf('אדום גדול'), colorOf('ומודגש'), colorOf('כמו אדום')]
await wait(50)
runCommand('undo')
caret('סוף')
runCommand('select_similar')
o.similarPlain = picked()

// ---- רשימת האובייקטים ----
runCommand('select_objects')
await wait(250)
const rows = () => [...document.querySelectorAll('.obj-row')]
o.objects = rows().map(r => r.textContent.replace('▦', ''))
rows()[1].click()
o.image = v.state.selection.node?.type.name
rows()[0].click()
await wait(50)
o.table = v.state.selection.ranges.length
const kinds = document.querySelector('.ol-tools select')
o.kinds = [...kinds.options].map(x => x.textContent)
kinds.value = 'image'
kinds.dispatchEvent(new Event('change'))
o.filtered = rows().map(r => r.dataset.kind)
kinds.value = ''
kinds.dispatchEvent(new Event('change'))

// ---- העתקת סגנונות מחיבור פתוח: סגנון חדש, וסגנון בשם קיים שמוחלף או נוסף בשם אחר ----
app.meta.title = 'חיבור המקור'
app.meta.styles.para.summary.color = '#385723'
app.meta.styles.heading[1].color = '#7b2036'
app.meta.styles.wchars = { t1: { name: 'שם ספר', italic: true } }
app.metaChanged()
const file = JSON.stringify(serializeTab(app.tab))
const { docState } = await import('ky/src/ctx/doc.js')
for (const t of [...docState.tabs]) if (t !== docState.tab) t.meta.title = 'אחר'
await app.file.newDoc('plain')
await wait(500)
v = app.view
runCommand('styles_organizer')
await wait(250)
const source = dlg().querySelector('.so-source select')
const pickSource = name => {
  source.value = [...source.options].find(x => x.textContent === name).value
  source.dispatchEvent(new Event('change'))
}
pickSource('חיבור המקור')
const line = key => dlg().querySelector(`.so-row[data-key="${key}"]`)
o.rows = [...dlg().querySelectorAll('.so-row')].map(r =>
  [r.dataset.kind, r.dataset.key, !!r.querySelector('.so-same')].join()
)
for (const key of ['ured', 'summary', 'h1', 't1']) line(key).querySelector('input').click()
o.count = dlg().querySelector('.so-tools .hint').textContent
press('העתקה לחיבור הזה')
await wait(80)
const named = name => Object.entries(app.meta.styles.para).filter(([, st]) => st.name.startsWith(name))
o.copied = [
  named('אדום').map(([id, st]) => [/^u\w{6}$/.test(id), st.color, st.size, st.next === id]),
  app.meta.styles.para.summary.color,
  app.meta.styles.heading[1].color,
  Object.values(app.meta.styles.wchars)
]
runCommand('undo')
o.copyUndo = [
  named('אדום').length,
  app.meta.styles.para.summary.color ?? null,
  app.meta.styles.heading[1].color ?? null
]

// ---- מקובץ, בלי לפתוח אותו; סגנון קיים נשאר והמועתק נוסף בשם אחר ----
const { metaOfFile, copyRows, copyStyles } = await import('ky/src/ui/dialogs/organizer.js')
const tabs = docState.tabs.length
const bad = JSON.parse(file)
bad.meta.styles.para.uevil = {
  name: 'רע',
  font: 'x";}body{color:red',
  size: 12,
  color: 'url(x)',
  tabs: '<b>',
  edges: 'top=</style>'
}
const from = await metaOfFile(new File([JSON.stringify(bad)], 'source.ktav'))
const wanted = copyRows(from).filter(r => ['summary', 'uevil', 'h2'].includes(r.key))
copyStyles(from, wanted, false)
o.fromFile = [
  docState.tabs.length === tabs,
  named('סיכום').map(([, st]) => st.name + '|' + (st.color ?? '')),
  named('כותרת 2').map(([, st]) => [st.bold, st.size, st.deco ?? null].join()),
  named('רע').map(([, { name, next, ...st }]) => st)
]
return o
