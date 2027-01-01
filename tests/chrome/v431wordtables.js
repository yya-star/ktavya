// טבלאות במסמך Word: תאים ממוזגים מוצגים כתא אחד, ובלי נגיעה הטבלה נשמרת בדיוק כמו שהייתה. מיזוג, פיצול, הוספה, מחיקה
// והעברה נשמרים, והקובץ שנפתח שוב מראה אותה טבלה; גם אחרי רצף ארוך של פעולות מקריות
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const F = await import('ky/src/io/fileops.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { cellSelection } = await import('ky/src/editor/cellselection.js')
const { TableGrid } = await import('ky/src/doc/tablegrid.js')
const { TextSelection } = await import('prosemirror-state')
const o = {}
const src = Uint8Array.from(atob(window.FIXW['tables.docx']), c => c.charCodeAt(0))
const mainPart = async bytes => new TextDecoder().decode(await zipParts(bytes.buffer)('word/document.xml', true))
const original = await mainPart(src.slice())
const tablesIn = xml => xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || []
// הטבלה השלישית: תא המשך שיש בו תוכן נכתב כתא לעצמו, כדי שיראו אותו גם ב־Word
const kept = xml => JSON.stringify(tablesIn(xml).slice(0, 2)) === JSON.stringify(tablesIn(original).slice(0, 2))
await F.openFile(new File([src], 'tables.docx'))
await settle(800)
const view = () => app.view
const save = async () => {
  const { bytes } = await writeWordDocx(view().state.doc, app.meta, app.tab.wordPkg)
  return { bytes, xml: await mainPart(bytes.slice()) }
}
const tables = doc => doc.children.filter(n => n.type.name === 'table')
// שורה לכל שורה: הטקסט של כל תא, ×רוחב וגובה כשהוא ממוזג, והרקע
const shape = table =>
  table.children.map(row =>
    row.children
      .map(({ attrs: a, textContent }) => {
        const size = a.colspan * a.rowspan > 1 ? `×${a.colspan},${a.rowspan}` : ''
        return textContent + size + (a.background || '')
      })
      .join(' | ')
  )
const spot = text => {
  let at = null
  view().state.doc.descendants((n, pos) => {
    if (at === null && /^table_(cell|header)$/.test(n.type.name) && n.textContent === text) at = pos
  })
  return at
}
const select = (from, to = from) =>
  view().dispatch(view().state.tr.setSelection(cellSelection(view().state.doc, spot(from), spot(to))))
const caret = text =>
  view().dispatch(view().state.tr.setSelection(TextSelection.create(view().state.doc, spot(text) + 2)))
const press = async change => {
  const box = [...document.querySelectorAll('.dlg')].at(-1)
  change?.(box)
  box.querySelector('.btn.pri').click()
  await settle(50)
}
// הקובץ תקין: בכל שורה תאים על כל העמודות, וכל תא המשך עומד מתחת לתא באותו רוחב
const problems = xml => {
  const found = []
  for (const table of tablesIn(xml)) {
    // בלי הרשת הקודמת שבשינוי במעקב
    const columns = table.split('<w:tblGridChange', 1)[0].match(/<w:gridCol\b/g).length
    if (table.split('<w:tblGrid>').length !== table.split('</w:tblGrid>').length) found.push('רשת שבורה')
    let above = new Map()
    for (const row of table.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g)) {
      const now = new Map()
      let col = Number(/<w:gridBefore w:val="(\d+)"/.exec(row)?.[1] || 0)
      for (const cell of row.match(/<w:tc>[\s\S]*?<\/w:tc>/g)) {
        const span = Number(/<w:gridSpan w:val="(\d+)"/.exec(cell)?.[1] || 1),
          merge = /<w:vMerge\b[^>]*>/.exec(cell)?.[0]
        if (merge) {
          if (!merge.includes('restart') && above.get(col) !== span) found.push('המשך בלי תא מעליו')
          now.set(col, span)
        }
        col += span
      }
      if (col !== columns) found.push(`${col} עמודות במקום ${columns}`)
      above = now
    }
  }
  if (new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror')) found.push('XML')
  return found
}
// שמירה ופתיחה: מה שחזר מהקובץ הוא מה שהיה במסמך
const check = async index => {
  const { bytes, xml } = await save(),
    again = (await readDocx(bytes.slice().buffer, { word: true })).doc,
    [now, back] = [view().state.doc, again].map(d => tables(d).map(shape))
  const wrong = problems(xml)
  if (JSON.stringify(now) !== JSON.stringify(back)) wrong.push('נפתח אחרת', back)
  const shown = index === undefined ? [] : now[index]
  return wrong.length ? { shown, wrong } : shown
}

const start = view().state.doc
o.opened = tables(start).map(shape)
o.untouched = kept((await save()).xml)

const back = async () => {
  for (let i = 0; i < 50 && !view().state.doc.eq(start); i++) runCommand('undo')
}
const step = async (name, index, act) => {
  await act()
  o[name] = await check(index)
  await back()
}
await step('merge', 1, () => {
  select('ח1', 'ט2')
  runCommand('table_merge')
})
await step('mergeMore', 0, () => {
  select('ב3', 'ב4')
  runCommand('table_merge')
})
await step('splitMerged', 0, async () => {
  caret('ריבוע')
  runCommand('table_split')
  await press()
})
await step('splitPlain', 1, async () => {
  caret('ט2')
  runCommand('table_split')
  await press(box => (box.querySelectorAll('[type=number]')[1].value = 2))
})
await step('rowInside', 0, () => {
  caret('ב3')
  runCommand('table_row')
})
await step('columnInside', 0, () => {
  caret('ב2')
  runCommand('table_col')
})
await step('deleteRow', 0, () => {
  caret('ב2')
  runCommand('table_delrow')
})
await step('deleteColumn', 0, () => {
  caret('ג4')
  runCommand('table_delcol')
})
await step('fill', 0, () => {
  const at = spot('גבוה')
  const node = view().state.doc.nodeAt(at)
  view().dispatch(view().state.tr.setNodeMarkup(at, null, { ...node.attrs, background: '#00FF00' }))
})
await step('typed', 0, () => {
  const { tr } = view().state
  view().dispatch(tr.insertText('עוד ', spot('ריבוע') + 2))
})
o.undone = kept((await save()).xml)
// תא המשך שיש בו תוכן: המבנה חסום, והטקסט נשמר
caret('מתחת')
o.odd = [runCommand('table_merge'), runCommand('table_row')]

// טבלה מורכבת: הסמן לא נעצר בין שתי שורות, ומה שמקלידים לא מחלק אותה
{
  const rows = []
  view().state.doc.descendants((n, pos) => void (n.attrs.grid && rows.push([pos, pos + n.nodeSize])))
  const place = pos => {
    view().dispatch(view().state.tr.setSelection(TextSelection.create(view().state.doc, pos)))
    return [rows[0][0], ...rows.map(r => r[1])].indexOf(view().state.selection.from)
  }
  o.between = [rows.length, place(rows[2][1]), place(rows[1][1]), place(rows[0][1])]
  view().dispatch(view().state.tr.insertText('נכתב'))
  const { xml } = await save()
  o.whole = [xml.match(/<w:tbl>/g).length - original.match(/<w:tbl>/g).length, xml.includes('נכתב'), problems(xml)]
}

// פעולות מקריות, ושמירה אחרי כל אחת
let seed = 11
const rnd = n => (seed = (seed * 48271) % 2147483647) % n
const COMMANDS = [
  'table_row',
  'table_row_before',
  'table_col',
  'table_col_before',
  'table_delrow',
  'table_delcol',
  'table_move_up',
  'table_move_down',
  'table_move_left',
  'table_move_right'
]
const failed = []
let done = 0
for (let round = 0; round < 8 && !failed.length; round++) {
  await back()
  for (let i = 0; i < 8 && !failed.length; i++) {
    const found = []
    view().state.doc.forEach((n, pos) => n.type.name === 'table' && found.push([n, pos + 1]))
    const [table, from] = found[rnd(2)],
      { cells } = new TableGrid(table),
      pick = () => from + cells[rnd(cells.length)].pos,
      kind = rnd(4)
    if (table.textContent.includes('תוכן נסתר')) continue
    const ends = [pick(), pick()]
    view().dispatch(
      view().state.tr.setSelection(
        kind < 2 ? cellSelection(view().state.doc, ...ends) : TextSelection.near(view().state.doc.resolve(ends[0] + 1))
      )
    )
    const command = kind < 2 ? 'table_merge' : kind === 2 ? 'table_split' : COMMANDS[rnd(COMMANDS.length)]
    runCommand(command)
    if (command === 'table_split') {
      const size = [1 + rnd(3), 1 + rnd(3)]
      await press(box => box.querySelectorAll('[type=number]').forEach((input, k) => (input.value = size[k])))
      document.querySelector('.dlg .dlg-x')?.click()
    }
    done++
    const result = await check().catch(e => ({ wrong: [String(e)] }))
    if (result.wrong) failed.push({ round, i, command, wrong: result.wrong, now: tables(view().state.doc).map(shape) })
  }
}
o.random = [done > 40, failed]
o.errors = app.errors.length
return o
