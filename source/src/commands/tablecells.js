// @ts-check
// מבנה הטבלה: הוספה, מחיקה, מיזוג, פיצול והעברה של תאים, שורות ועמודות, גם בטבלה עם תאים ממוזגים
import { deleteRow, deleteColumn, deleteTable, mergeCells } from 'prosemirror-tables'
import { TextSelection } from 'prosemirror-state'
import { newId } from '../util.js'
import { joinEdges } from '../doc/gridedges.js'
import { isCellSelection } from '../editor/cellselection.js'
import { stop } from '../ui/dialogs/actionForm.js'
import { splitDialog, deleteDialog } from '../ui/dialogs/tablecells.js'
import { TABLE_ICONS } from '../ui/shell/ribbon/tableicons.js'
import { def } from './registry.js'
import { applyGrid, inTable, tableContext } from './tablecontext.js'
import { commit, stillSelected } from './transaction.js'

const MOST_COLUMNS = 63

// ---------- הוספה: כמו ב־Word, מתווספות שורות או עמודות כמספר אלה שנבחרו ----------
const addRows = below =>
  inTable((v, ctx) => {
    const { rect, grid } = ctx
    grid.insertRows(below ? rect.bottom : rect.top, rect.bottom - rect.top, below ? rect.bottom - 1 : rect.top)
    return applyGrid(v, ctx)
  })
const addColumns = after =>
  inTable((v, ctx) => {
    const { rect, grid } = ctx,
      count = rect.right - rect.left
    if (grid.width + count > MOST_COLUMNS) return stop('בטבלה יכולות להיות עד 63 עמודות.')
    grid.insertColumns(after ? rect.right : rect.left, count, after ? rect.right - 1 : rect.left)
    return applyGrid(v, ctx)
  })
def('table_row_before', 'טבלה: הוספת שורה מעל', 'טבלה', addRows(false), {
  icon: TABLE_ICONS.rowAbove,
  short: 'הוספה מעל'
})
def('table_row', 'טבלה: הוספת שורה מתחת', 'טבלה', addRows(true), { icon: '▦+ש', short: 'הוספה מתחת' })
def('table_col_before', 'טבלה: הוספת עמודה מימין', 'טבלה', addColumns(false), {
  icon: TABLE_ICONS.columnRight,
  short: 'הוספה מימין'
})
def('table_col', 'טבלה: הוספת עמודה משמאל', 'טבלה', addColumns(true), { icon: '▦+ע', short: 'הוספה משמאל' })

// ---------- מחיקה ----------
const run = (v, command) => command(v.state, v.dispatch, v)
const removeRows = (v, { rect, grid }) => run(v, rect.bottom - rect.top === grid.height ? deleteTable : deleteRow)
const removeColumns = (v, { rect, grid }) => run(v, rect.right - rect.left === grid.width ? deleteTable : deleteColumn)
def('table_delrow', 'טבלה: מחיקת שורה', 'טבלה', inTable(removeRows), { icon: '▦−ש' })
def('table_delcol', 'טבלה: מחיקת עמודה', 'טבלה', inTable(removeColumns), { icon: '▦−ע' })
def(
  'table_delete',
  'טבלה: מחיקת הטבלה',
  'טבלה',
  inTable(v => run(v, deleteTable)),
  { icon: '▦✕' }
)
def(
  'table_delcells',
  'טבלה: מחיקת תאים…',
  'טבלה',
  inTable((v, ctx) => {
    const { state } = v
    deleteDialog(kind => {
      if (!stillSelected(v, state)) return stop('הבחירה השתנתה. יש לבחור את התאים מחדש.')
      if (kind === 'row') return removeRows(v, ctx)
      if (kind === 'column') return removeColumns(v, ctx)
      if (!ctx.grid.closeUp(ctx.rect, kind === 'up')) return stop('אי אפשר להזיז תאים כשיש ביניהם תאים ממוזגים.')
      return applyGrid(v, ctx)
    })
    return true
  }),
  { icon: TABLE_ICONS.deleteCells, short: 'מחיקת תאים' }
)

/** הפקודה ש־Backspace מפעיל כשנבחרו שורות או עמודות שלמות (Delete רק מרוקן את התאים); null – הבחירה חלקית
 * @param {any} state */
export function wholeSelection(state) {
  const ctx = isCellSelection(state.selection) && tableContext(state)
  if (!ctx) return null
  const { rect, grid } = ctx
  if (grid.within(rect).length === 1) return null
  if (rect.left === 0 && rect.right === grid.width) return 'table_delrow'
  return rect.top === 0 && rect.bottom === grid.height ? 'table_delcol' : null
}

// ---------- מיזוג ופיצול ----------
def(
  'table_merge',
  'טבלה: מיזוג תאים',
  'טבלה',
  inTable((v, { grid, rect, start }) => {
    const cells = grid.within(rect)
    if (cells.length < 2) return stop('יש לסמן שני תאים או יותר, ואז למזג אותם.')
    const at = start + cells[0].pos,
      edges = joinEdges(cells[0], cells.at(-1))
    const merge = (state, dispatch) =>
      mergeCells(state, tr => dispatch(tr.setNodeMarkup(at, null, { ...tr.doc.nodeAt(at).attrs, edges })))
    return isCellSelection(v.state.selection) && run(v, merge)
      ? true
      : stop('אי אפשר למזג את התאים האלה: תא ממוזג נמצא רק בחלקו בתוך הבחירה.')
  }),
  { icon: '▦⊔' }
)
def(
  'table_split',
  'טבלה: פיצול תאים…',
  'טבלה',
  inTable((v, ctx) => {
    const { state } = v,
      { grid, rect } = ctx,
      cells = grid.within(rect),
      merged = cells.length === 1 && cells[0].rowspan * cells[0].colspan > 1
    splitDialog(
      {
        columns: merged ? cells[0].colspan : 2,
        rows: merged ? cells[0].rowspan : 1,
        several: cells.length > 1
      },
      (columns, rows, merge) => {
        if (!stillSelected(v, state)) return stop('הבחירה השתנתה. יש לבחור את התאים מחדש.')
        if (columns * rows === 1 && (!merge || cells.length < 2)) return stop('יש לבחור יותר מעמודה אחת או משורה אחת.')
        const wide = merge ? columns : (rect.right - rect.left) * columns
        if (grid.width - (rect.right - rect.left) + wide > MOST_COLUMNS) return stop('בטבלה יכולות להיות עד 63 עמודות.')
        for (const cell of merge ? [grid.mergeCells(rect)] : cells) grid.splitCell(cell, columns, rows)
        return applyGrid(v, ctx)
      }
    )
    return true
  }),
  { icon: '▦⊓', short: 'פיצול תאים' }
)
def(
  'table_split_table',
  'טבלה: פיצול הטבלה',
  'טבלה',
  inTable((v, { grid, rect, node, pos, start }) => {
    if (grid.crossesRow(rect.top)) return stop('אי אפשר לפצל כאן: תא ממוזג נמשך משורה לשורה.')
    const { state } = v,
      gap = state.schema.nodes.paragraph.create({ id: newId() })
    const parts = rect.top ? grid.cut(rect.top) : [node]
    const tr = state.tr.replaceWith(pos, pos + node.nodeSize, rect.top ? [parts[0], gap, parts[1]] : [gap, node])
    // הסמן בשורה הריקה שבין הטבלאות
    tr.setSelection(TextSelection.create(tr.doc, (rect.top ? pos + parts[0].nodeSize : start - 1) + 1))
    return commit(v, tr)
  }),
  {
    icon: TABLE_ICONS.splitTable,
    short: 'פיצול הטבלה',
    desc: 'השורה שבה הסמן פותחת טבלה חדשה. בשורה הראשונה נוספת שורה ריקה מעל הטבלה'
  }
)

// ---------- העברה ----------
const move = (axis, dir) =>
  inTable((v, ctx) => {
    if (!ctx.grid[axis](ctx.rect, dir)) return true
    return applyGrid(v, ctx)
  })
def('table_move_up', 'טבלה: העברת השורה למעלה', 'טבלה', move('moveRows', -1), { icon: TABLE_ICONS.moveUp })
def('table_move_down', 'טבלה: העברת השורה למטה', 'טבלה', move('moveRows', 1), { icon: TABLE_ICONS.moveDown })
def('table_move_right', 'טבלה: העברת העמודה ימינה', 'טבלה', move('moveColumns', -1), { icon: TABLE_ICONS.moveRight })
def('table_move_left', 'טבלה: העברת העמודה שמאלה', 'טבלה', move('moveColumns', 1), { icon: TABLE_ICONS.moveLeft })
