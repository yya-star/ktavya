// רשימות במסמך Word: אותן גלריות ואותם חלונות. תבנית חדשה נכתבת ב־numbering.xml, התבניות שהיו בקובץ לא משתנות,
// ופסקאות שלא נגעו בהן נשמרות כמו במקור
const { app } = await import('ky/src/ctx.js')
const C = await import('ky/src/commands.js')
const F = await import('ky/src/io/fileops.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { computeLabels } = await import('ky/src/word/wordmode/view.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { undo } = await import('prosemirror-history')
const { TextSelection } = await import('prosemirror-state')
const { MULTILEVEL, kindLevel } = await import('ky/src/doc/listformat.js')
const closeHistory = tr => tr.setMeta('closeHistory$', true)
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
await app.file.newDoc('plain')
await w(300)
// מסמך לדוגמה: שלושה פריטים ממוספרים, פסקה, ופסקאות רגילות
const p = t => S.nodes.paragraph.create({ id: newId() }, S.text(t)),
  li = t => S.nodes.list_item.create(null, p(t))
const source = S.nodes.doc.create(null, [
  S.nodes.ordered_list.create({ kind: 'decimal' }, ['אחד', 'שניים', 'שלושה'].map(li)),
  ...['ביניים', 'ארבעה', 'חמישה', 'שישה', 'שבעה', 'סוף'].map(p)
])
const file = new Uint8Array(await exportDOCX(source, app.meta).blob.arrayBuffer())
const part = async (bytes, name) => new TextDecoder().decode(await zipParts(bytes.slice().buffer)(name, true))
const abstractsOf = xml => xml.match(/<w:abstractNum .*?<\/w:abstractNum>/g) || []
const numsOf = xml => xml.match(/<w:num .*?<\/w:num>/g) || []
const was = await part(file, 'word/numbering.xml')

let tab
const open = async () => {
  tab = await F.openWord(new File([file], 'lists.docx'))
  await w(300)
}
const rows = (doc = app.view.state.doc, meta = app.meta) => {
  const labels = new Map(computeLabels(doc, meta).map(([pos, , label]) => [pos, label]))
  const out = []
  doc.descendants((n, pos) => {
    if (!n.isTextblock) return true
    const [num, label] = ((labels.has(pos) ? labels.get(pos) : n.attrs.wl) || '').split('|')
    out.push((num ? '  '.repeat(+num.split(':')[1]) + label : '|') + ' ' + n.textContent)
    return false
  })
  return out
}
const pick = (a, b = a) => {
  let from, to
  app.view.state.doc.descendants((n, pos) => {
    if (n.isTextblock && n.textContent === a) from ??= pos + 1
    if (n.isTextblock && n.textContent === b) to = pos + 1 + n.content.size
  })
  const one = a === b ? from : to
  app.view.dispatch(closeHistory(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, from, one))))
}
const lastToast = () => [...document.querySelectorAll('.toast')].at(-1)?.firstChild.textContent
/** שמירה ופתיחה מחדש. מה שהיה בקובץ צריך להישאר, והתוויות צריכות להיות אותן תוויות */
const saved = async () => {
  const { bytes } = await writeWordDocx(app.view.state.doc, app.meta, tab.wordPkg),
    xml = await part(bytes, 'word/numbering.xml'),
    again = await readDocx(bytes.slice().buffer, { word: true }),
    plain = await readDocx(bytes.slice().buffer)
  return {
    valid: !new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror'),
    kept: [...abstractsOf(was), ...numsOf(was)].every(x => xml.includes(x)),
    added: abstractsOf(xml).slice(abstractsOf(was).length),
    nums: numsOf(xml).slice(numsOf(was).length),
    same: JSON.stringify(rows(again.doc, again.meta)) === JSON.stringify(rows()),
    lists: plain.doc.content.content.map(n => n.type.name).join(' ')
  }
}
const short = ({ added, ...rest }) => ({ ...rest, added: added.length })

await open()
o.opened = [!!app.meta.word, rows()]
o.untouched = short(await saved())

// ---- תבנית מהגלריה לפסקאות רגילות, ולחיצה שנייה שמבטלת ----
pick('ארבעה', 'שישה')
C.applyFormat({ spec: kindLevel('heb-parens', 0) })
o.parens = rows()
{
  const s = await saved()
  o.parensSaved = { ...short(s), first: s.added[0].match(/<w:lvl w:ilvl="0">.*?<\/w:lvl>/)[0] }
}
C.applyFormat({ spec: kindLevel('heb-parens', 0) })
o.pressAgain = rows()
undo(app.view.state, app.view.dispatch)
undo(app.view.state, app.view.dispatch)
o.undone = rows()

// ---- תבליט מיוחד, בצבע ובגודל ----
pick('ארבעה', 'חמישה')
C.applyFormat({ spec: { fmt: 'bullet', text: '➢', color: '#1155aa', size: 16 } })
await w(100)
{
  const s = await saved(),
    dom = [...app.view.dom.querySelectorAll('p')].find(x => x.textContent === 'ארבעה'),
    css = getComputedStyle(dom, '::before')
  o.bullet = [rows(), short(s), s.added[0].match(/<w:rPr>.*?<\/w:rPr>/)[0], css.color, css.fontSize]
}

// ---- רשימה קיימת מהקובץ מקבלת תבנית אחרת; התבנית המקורית נשארת בקובץ ----
await open()
pick('שניים')
C.applyFormat({ spec: kindLevel('upper-roman', 0) })
o.wholeList = [rows(), short(await saved())]
undo(app.view.state, app.view.dispatch)
pick('שניים', 'שלושה')
C.applyFormat({ spec: kindLevel('heb-g', 0) })
o.partOfList = rows()

// ---- רשימה מרובת רמות ----
await open()
pick('אחד')
C.applyFormat({ levels: MULTILEVEL[0].levels })
pick('שניים')
C.runCommand('list_sink')
pick('שלושה')
C.runCommand('list_sink')
C.runCommand('list_sink')
o.legal = [rows(), short(await saved())]
o.current = (({ level, label, value, ruled }) => ({ level, label, value, ruled }))(C.currentList())

// ---- ערך, המשך והתחלה מחדש ----
await open()
pick('שניים')
C.setListValue(7)
o.value = [rows(), short(await saved())]
pick('ארבעה', 'שישה')
C.runCommand('list_heb')
pick('ארבעה')
o.continues = [C.runCommand('list_continue'), rows(), short(await saved())]
pick('חמישה')
o.fromOne = [C.runCommand('list_from_one'), rows()]
pick('סוף')
o.notList = [C.setListValue(3), lastToast()]

// ---- כניסות וביטול ----
await open()
pick('אחד')
C.setListIndent({ ind: { start: 1000, hang: 800 }, suff: 'space' })
await w(100)
{
  const s = await saved(),
    css = getComputedStyle([...app.view.dom.querySelectorAll('p')].find(x => x.textContent === 'שניים'))
  o.indent = [
    rows(),
    short(s),
    s.added[0].match(/<w:lvl w:ilvl="0">.*?<\/w:lvl>/)[0],
    css.marginInlineStart,
    css.textIndent
  ]
}
pick('שניים')
C.runCommand('list_none')
o.none = [rows(), short(await saved())]
return o
