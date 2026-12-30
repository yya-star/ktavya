// @ts-check
// שורת טבלה שיורדת (מחיקה שהתקבלה או הוספה שנדחתה) כשתאים ממוזגים לגובה עוברים דרכה: התא שמעליה מתקצר, ומה שהתחיל
// בה ממשיך בשורה הבאה כתא ריק, כמו ב־Word. בלי זה נשארת טבלה שבה מספר התאים בשורות אינו שווה.
import { EditorState } from 'prosemirror-state'
import { TableGrid, blankContent } from '../../doc/tablegrid.js'
import { blockChange } from './marks.js'

/** מכין את הטבלה למחיקת השורה שבמקום pos. המקומות שעד השורה לא זזים @param {any} tr @param {number} pos */
export function mendSpans(tr, pos) {
  const $pos = tr.doc.resolve(pos),
    row = $pos.index(),
    start = $pos.start(),
    { cells } = new TableGrid($pos.parent)
  const next = pos + $pos.nodeAfter.nodeSize
  for (const cell of cells.filter(c => c.row === row && c.rowspan > 1).reverse()) {
    const before = cells.filter(c => c.row === row + 1 && c.col < cell.col).at(-1)
    tr.insert(
      before ? start + before.pos + before.node.nodeSize : next + 1,
      cell.node.type.create({ ...cell.node.attrs, rowspan: cell.rowspan - 1 }, blankContent(cell.node))
    )
  }
  for (const cell of cells)
    if (cell.row < row && cell.row + cell.rowspan > row)
      tr.setNodeAttribute(start + cell.pos, 'rowspan', cell.rowspan - 1)
}

/** הטבלה בלי השורות שיורדות @param {any} table @param {'ins' | 'del'} drop */
export function withoutRows(table, drop) {
  const gone = table.children.filter(row => blockChange(row, drop))
  if (!gone.length || gone.length === table.childCount) return table
  const { tr } = EditorState.create({ doc: table })
  table.forEach((row, offset) => {
    if (gone.includes(row)) {
      const at = tr.mapping.map(offset)
      mendSpans(tr, at)
      tr.delete(at, at + row.nodeSize)
    }
  })
  return tr.doc
}
