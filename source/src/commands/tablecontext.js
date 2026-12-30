// @ts-check
// הטבלה שבה הסמן, התאים שנבחרו בה, והחלפתה בטבלה חדשה בלי לאבד את הבחירה. משותף לכל פקודות הטבלה.
import { TextSelection } from 'prosemirror-state'
import { TableGrid } from '../doc/tablegrid.js'
import { cellSelection, isCellSelection } from '../editor/cellselection.js'
import { stop } from '../ui/dialogs/actionForm.js'
import { V } from './registry.js'
import { canWrite, commit } from './transaction.js'

export const NO_TABLE = 'יש להציב את הסמן בתא בטבלה.'

/** @typedef {import('../doc/tablegrid.js').GridCell} GridCell */

/** הטבלה שסביב הסמן @param {any} state @returns {{ node: any, pos: number } | null} */
export function tableAt(state) {
  const { $from } = state.selection
  for (let d = $from.depth; d > 0; d--)
    if ($from.node(d).type.spec.tableRole === 'table') return { node: $from.node(d), pos: $from.before(d) }
  return null
}

function cellPos($pos) {
  for (let d = $pos.depth; d > 0; d--) if (/cell$/.test($pos.node(d).type.spec.tableRole || '')) return $pos.before(d)
  return null
}

/** הרשת של הטבלה, שני קצות הבחירה בה והמלבן שביניהם; null – הבחירה אינה בתוך טבלה אחת
 * @param {any} state */
export function tableContext(state) {
  const table = tableAt(state)
  if (!table) return null
  const { selection } = state,
    grid = new TableGrid(table.node),
    start = table.pos + 1
  const [from, to] = isCellSelection(selection)
    ? [selection.$anchorCell.pos, selection.$headCell.pos]
    : [cellPos(selection.$anchor), cellPos(selection.$head)]
  const anchor = grid.cellAt(from - start),
    head = grid.cellAt(to - start)
  if (!anchor || !head) return null
  return { ...table, grid, anchor, head, rect: grid.whole(grid.rectOf([anchor, head])), start }
}

/** מריץ פעולה על הטבלה שבה הסמן, או מסביר מה חסר
 * @param {(v: any, ctx: NonNullable<ReturnType<typeof tableContext>>) => any} action */
export const inTable = action => () => {
  const v = V()
  if (!canWrite(v)) return false
  const ctx = tableContext(v.state)
  return ctx ? action(v, ctx) : stop(NO_TABLE)
}

/** מכניס את הרשת ששונתה במקום הטבלה. רק השורות שהשתנו מוחלפות; הסמן נשאר בתא שלו, או עובר לתאים של select
 * @param {any} v @param {any} ctx @param {GridCell[]} [select] */
export function applyGrid(v, ctx, select) {
  const { state } = v,
    { selection } = state,
    { table, places } = ctx.grid.build(),
    old = ctx.node,
    tr = state.tr
  const most = Math.min(old.childCount, table.childCount)
  let head = 0,
    tail = 0
  while (head < most && old.child(head) === table.child(head)) head++
  while (tail < most - head && old.child(old.childCount - 1 - tail) === table.child(table.childCount - 1 - tail)) tail++
  const size = (node, a, b) => node.content.cutByIndex(a, b).size
  const from = ctx.start + size(old, 0, head)
  tr.replaceWith(
    from,
    from + size(old, head, old.childCount - tail),
    table.content.cutByIndex(head, table.childCount - tail)
  )
  const at = cell => (places.has(cell) ? ctx.start + places.get(cell) : null)
  if (select?.length) tr.setSelection(cellSelection(tr.doc, at(select[0]), at(select.at(-1))))
  else if (isCellSelection(selection)) {
    const ends = [at(ctx.anchor), at(ctx.head)]
    tr.setSelection(
      ends.includes(null)
        ? TextSelection.near(tr.doc.resolve((ends.find(x => x !== null) ?? ctx.start) + 1))
        : cellSelection(tr.doc, ends[0], ends[1])
    )
  } else if (at(ctx.anchor) !== null) {
    // הסמן נשאר באותו מקום בתוך התא
    const shift = at(ctx.anchor) - ctx.start - ctx.anchor.pos,
      place = pos => tr.doc.resolve(Math.min(pos + shift, at(ctx.anchor) + ctx.anchor.node.nodeSize - 1))
    tr.setSelection(
      ctx.anchor === ctx.head
        ? TextSelection.between(place(selection.anchor), place(selection.head))
        : TextSelection.near(place(selection.anchor))
    )
  }
  return commit(v, tr)
}
