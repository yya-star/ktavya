// טבלאות – מבנה: בחירה, הוספה לפי מספר השורות והעמודות שנבחרו (גם עם תאים ממוזגים), מחיקה והזזה של תאים, Backspace,
// מיזוג, פיצול תאים, פיצול הטבלה והעברת שורות ועמודות. הכול דרך הפקודות והחלונות, ולכל פעולה ביטול אחד
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { cellSelection } = await import('ky/src/editor/cellselection.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const P = (t, a) => N.paragraph.create({ id: newId(), ...a }, t ? schema.text(t) : null)
const cell = (t, a, head) => N[head ? 'table_header' : 'table_cell'].create(a, P(t))
const row = (...cells) => N.table_row.create(null, cells)
const o = {}

let v
const open = (...blocks) => {
  addTab(makeTab(N.doc.create(null, blocks), newDocMeta('טבלאות')))
  v = app.view
}
const tables = () => {
  const out = []
  v.state.doc.forEach((n, pos) => n.type.name === 'table' && out.push({ n, pos }))
  return out
}
// שורה לכל שורה בטבלה; תא: הטקסט, H לכותרת, ואחריו רוחב×גובה כשהוא ממוזג
const dump = (at = 0) =>
  tables()[at].n.content.content.map(r =>
    r.content.content
      .map(c => {
        const { colspan: w, rowspan: h } = c.attrs
        return (c.type.name === 'table_header' ? 'H:' : '') + c.textContent + (w * h > 1 ? `[${w}×${h}]` : '')
      })
      .join('|')
  )
const cellPos = text => {
  let at = null
  v.state.doc.descendants((n, pos) => {
    if (at === null && /cell|header/.test(n.type.name) && n.textContent === text) at = pos
  })
  return at
}
const caret = text => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, cellPos(text) + 2)))
const cells = (from, to = from) =>
  v.dispatch(v.state.tr.setSelection(cellSelection(v.state.doc, cellPos(from), cellPos(to))))
const chosen = () => {
  const out = []
  v.state.selection.forEachCell?.(c => out.push(c.textContent))
  return out.join(',')
}
const key = k => v.dom.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const press = async () => {
  dlg().querySelector('.btn.pri').click()
  await wait(60)
}
// פעולה, התוצאה, ובדיקה שביטול אחד מחזיר את המסמך
const act = async (name, change) => {
  const before = v.state.doc
  await change()
  const result = { table: tables().length ? dump() : null }
  runCommand('undo')
  o[name] = { ...result, undo: v.state.doc.eq(before) }
  runCommand('redo')
}

const plain = () => [row(cell('א1'), cell('ב1'), cell('ג1')), row(cell('א2'), cell('ב2'), cell('ג2'))]
const third = () => row(cell('א3'), cell('ב3'), cell('ג3'))
const grid = () => N.table.create(null, [...plain(), third()])

// ---------- בחירה ----------
open(P('לפני'), grid(), P('אחרי'))
await wait(500)
const pick = (id, at) => {
  caret(at)
  runCommand(id)
  return chosen()
}
o.select = {
  cell: pick('table_select_cell', 'ב2'),
  col: pick('table_select_col', 'ב2'),
  row: pick('table_select_row', 'ב2'),
  all: pick('table_select_all', 'ב2')
}

// ---------- הוספה: כמספר השורות או העמודות שנבחרו, בעיצוב של השכן ----------
const styled = () =>
  N.table.create(null, [
    row(cell('כ1', { colwidth: [100] }, true), cell('כ2', { colwidth: [200] }, true)),
    N.table_row.create({ height: 12 }, [
      N.table_cell.create({ colwidth: [100], background: '#ffeecc', valign: 'middle' }, P('א', { align: 'center' })),
      cell('ב', { colwidth: [200] })
    ])
  ])
open(styled(), P('סוף'))
await act('rowBelow', () => {
  caret('א')
  runCommand('table_row')
})
const added = tables()[0].n.child(2)
o.inherits = {
  height: added.attrs.height,
  background: added.child(0).attrs.background,
  valign: added.child(0).attrs.valign,
  width: added.child(0).attrs.colwidth,
  align: added.child(0).firstChild.attrs.align,
  newId: added.child(0).firstChild.attrs.id !== tables()[0].n.child(1).child(0).firstChild.attrs.id
}
// שורה שמתווספת מתחת לכותרת אינה כותרת, ומעליה – כן
await act('belowHeader', () => {
  caret('כ1')
  runCommand('table_row')
})
await act('aboveHeader', () => {
  caret('כ1')
  runCommand('table_row_before')
})
open(styled(), P('סוף'))
await act('colAfter', () => {
  caret('ב')
  runCommand('table_col')
})
o.colWidths = tables()[0]
  .n.child(0)
  .content.content.map(c => c.attrs.colwidth[0])
open(grid(), P('סוף'))
await act('twoRowsAbove', () => {
  cells('א2', 'ב3')
  runCommand('table_row_before')
  o.caretKept = chosen()
})
await act('twoColsRight', () => {
  cells('א1', 'ב1')
  runCommand('table_col_before')
})

// תאים ממוזגים: הוספה בתוך תא ממוזג מרחיבה אותו
const merged = () =>
  N.table.create(null, [
    row(cell('רחב', { colspan: 2 }), cell('ג1')),
    row(cell('גבוה', { rowspan: 2 }), cell('ב2'), cell('ג2')),
    row(cell('ב3'), cell('ג3'))
  ])
open(merged(), P('סוף'))
await act('mergedRow', () => {
  caret('ב3')
  runCommand('table_row_before')
})
open(merged(), P('סוף'))
await act('mergedCol', () => {
  caret('ב2')
  runCommand('table_col_before')
})
o.domGrid = [...v.dom.querySelectorAll('table tr')].map(r => [...r.cells].map(c => c.colSpan + '×' + c.rowSpan))

// ---------- מחיקה ----------
open(grid(), P('סוף'))
await act('deleteShiftRight', async () => {
  caret('א2')
  runCommand('table_delcells')
  await press()
})
await act('deleteShiftUp', async () => {
  cells('ב1')
  runCommand('table_delcells')
  dlg().querySelector('[value=up]').click()
  await press()
})
await act('deleteRowChoice', async () => {
  caret('א3')
  runCommand('table_delcells')
  dlg().querySelector('[value=row]').click()
  await press()
})
open(grid(), P('סוף'))
await act('backspaceRow', () => {
  caret('א2')
  runCommand('table_select_row')
  key('Backspace')
})
await act('backspaceCol', () => {
  caret('ב1')
  runCommand('table_select_col')
  key('Backspace')
})
await act('deleteKeyClears', () => {
  caret('א1')
  runCommand('table_select_row')
  key('Delete')
})
await act('backspaceTable', () => {
  runCommand('table_select_all')
  key('Backspace')
})
// תא אחד: Backspace רק מרוקן אותו
open(grid(), P('סוף'))
cells('ב2')
key('Backspace')
o.backspaceCell = dump()

// ---------- מיזוג ופיצול ----------
open(grid(), P('סוף'))
caret('א1')
runCommand('table_merge')
o.mergeOne = document.querySelector('.toast')?.textContent.includes('יש לסמן שני תאים')
await act('merge', () => {
  cells('א1', 'ב2')
  runCommand('table_merge')
})
await act('splitMerged', async () => {
  caret('א1ב1א2ב2')
  runCommand('table_split')
  o.splitDefaults = [...dlg().querySelectorAll('[type=number]')].map(i => i.value)
  await press()
})
const split = async (columns, rows, merge) => {
  runCommand('table_split')
  const [a, b] = dlg().querySelectorAll('[type=number]')
  a.value = columns
  b.value = rows
  dlg().querySelector('[type=checkbox]').checked = merge
  await press()
}
open(N.table.create(null, [row(cell('א', { colwidth: [120] }), cell('ב', { colwidth: [90] }))]), P('סוף'))
await act('splitPlain', async () => {
  caret('א')
  await split(3, 2, false)
})
o.splitWidths = tables()[0]
  .n.child(0)
  .content.content.map(c => c.attrs.colwidth)
open(grid(), P('סוף'))
await act('splitTogether', async () => {
  cells('א1', 'ב1')
  await split(3, 1, true)
})
o.equalParts = (() => {
  const w = [...v.dom.querySelector('table tr').cells].slice(0, 3).map(c => c.offsetWidth)
  return Math.max(...w) - Math.min(...w) <= 2
})()
open(grid(), P('סוף'))
await act('splitEach', async () => {
  cells('א1', 'ב1')
  await split(2, 1, false)
})

// ---------- פיצול הטבלה והעברה ----------
open(P('לפני'), grid(), P('סוף'))
await act('splitTable', () => {
  caret('ב3')
  runCommand('table_split_table')
  const { $from } = v.state.selection
  o.twoTables = [tables().length, dump(1), $from.depth === 1 && !$from.parent.content.size]
})
open(grid())
caret('א1')
runCommand('table_split_table')
o.splitAtTop = v.state.doc.content.content.map(n => n.type.name)
open(merged(), P('סוף'))
caret('ב3')
runCommand('table_split_table')
o.splitCrossing = tables().length

open(grid(), P('סוף'))
await act('moveUp', () => {
  caret('ב3')
  runCommand('table_move_up')
  o.caretMoved = v.state.selection.$from.parent.textContent
})
await act('moveLeft', () => {
  caret('א1')
  runCommand('table_move_left')
})
o.edge = (caret('ב1'), runCommand('table_move_right'), dump()[0])
// שורות שתא ממוזג מחבר עוברות יחד
open(merged(), P('סוף'))
await act('moveMerged', () => {
  caret('ב2')
  runCommand('table_move_up')
})
o.valid = (v.state.doc.check(), true)

// ---------- מחוץ לטבלה ובתוך ביאור – הודעה ולא תקלה ----------
open(P('רק טקסט'))
o.outside = ['table_select_row', 'table_row', 'table_props', 'table_formula', 'table_fit_contents'].map(runCommand)
return o
