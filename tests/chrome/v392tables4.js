// טבלאות במסמך Word: המידות נכתבות לטבלה המקורית, ושאר המאפיינים שלה (סגנון, גבולות, הצללה) נשארים. שורה חדשה, פיצול
// הטבלה והמרה לטקסט נשמרים בקובץ תקין, ומה שאי אפשר לשמור חסום
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const F = await import('ky/src/io/fileops.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const src = Uint8Array.from(atob(window.FIXW['wordstyles.docx']), c => c.charCodeAt(0))
await F.openFile(new File([src], 'wordstyles.docx'))
await wait(1200)
const v = app.view
const save = async () => {
  const { bytes, report } = await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)
  const xml = new TextDecoder().decode(await zipParts(bytes.buffer)('word/document.xml', true))
  return { bytes, report, xml, table: /<w:tbl>[\s\S]*?<\/w:tbl>/.exec(xml)?.[0] || '' }
}
const caretIn = text => {
  let at = null
  v.state.doc.descendants((n, pos) => {
    if (at === null && n.isTextblock && n.textContent === text) at = pos
  })
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at + 1)))
}
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const press = async () => {
  dlg().querySelector('.btn.pri').click()
  await wait(80)
}
const count = (xml, part) => xml.split(part).length - 1
const valid = xml => !new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror')

const before = await save()
o.untouched = before.report
caretIn('תא א')
runCommand('table_props')
await wait(250)
const [, line, column] = dlg().querySelectorAll('[role=tabpanel]')
o.start = [line.querySelector('[type=number]').value, column.querySelector('[type=number]').value]
line.querySelector('[type=number]').value = 2
line.querySelector('[type=checkbox]').click()
column.querySelector('[type=number]').value = 4
await press()
const sized = await save()
o.sized = {
  height: /<w:trHeight [^>]*>/.exec(sized.table)?.[0],
  noBreak: [before, sized].map(x => x.table.includes('<w:cantSplit/>')),
  width: /<w:tblW [^>]*>/.exec(sized.table)?.[0],
  grid: sized.table.match(/<w:gridCol [^>]*>/g),
  cells: sized.table.match(/<w:tcW [^>]*>/g),
  kept: ['<w:tblStyle w:val="TableGrid"/>', 'w:val="double"', 'w:fill="DDEEFF"', '<w:bidiVisual/>'].every(x =>
    sized.table.includes(x)
  ),
  order: /<w:tblW [^>]*>.*<w:tblBorders>.*<w:tblLayout /.test(sized.table),
  paragraphs: sized.report.rewritten ?? null
}
const again = (await readDocx(sized.bytes.buffer, { word: true })).doc
again.descendants(n => {
  if (n.type.name === 'table_row') o.reopened = [n.attrs, ...n.content.content.map(c => c.attrs.colwidth)]
})
// חזרה למידות המקוריות: הטבלה נכתבת בדיוק כמו במקור
runCommand('undo')
o.undone = (await save()).table === before.table

caretIn('תא א')
runCommand('table_row')
runCommand('table_row')
runCommand('table_move_down')
const rows = await save()
o.rows = [count(rows.table, '<w:tr>'), count(rows.table, 'DDEEFF'), valid(rows.xml), rows.table.indexOf('תא א') > 0]
caretIn('תא א')
runCommand('table_split_table')
const split = await save()
o.split = [count(split.xml, '<w:tbl>'), count(split.xml, 'w:val="double"'), valid(split.xml)]
caretIn('תא א')
runCommand('table_to_text')
await press()
const text = await save()
o.text = [count(text.xml, '<w:tbl>'), valid(text.xml), /תא א[\s\S]{0,400}<w:tab\/>[\s\S]{0,400}תא ב/.test(text.xml)]
// טבלה חדשה במסמך Word
runCommand('table_quick_list')
caretIn('פריט')
o.limits = ['table_delcells', 'table_split', 'table_merge'].map(runCommand)
const fresh = await save()
o.fresh = [count(fresh.xml, '<w:tbl>'), valid(fresh.xml), fresh.xml.includes('<w:tblHeader/>')]
return o
