// @ts-check
// הכנסת טבלה חדשה לחיבור: היכן היא נכנסת, ובניית השורות והתאים שלה
import { TextSelection } from 'prosemirror-state'
import { MM, newId } from '../util.js'
import { commit } from './transaction.js'

/** תא. content – הפסקאות שבו: טקסט, או פסקה מוכנה
 * @param {any} schema @param {any[]} content @param {any} [attrs] */
function cellNode(schema, content, attrs = null, header = false) {
  const { nodes } = schema
  const paragraphs = content.map(part =>
    typeof part === 'string' ? nodes.paragraph.create({ id: newId() }, part ? schema.text(part) : null) : part
  )
  return (header ? nodes.table_header : nodes.table_cell).create(
    attrs,
    paragraphs.length ? paragraphs : [nodes.paragraph.create({ id: newId() })]
  )
}

/** טבלה משורות של תאים. fit – התאמת הרוחב, או רוחב כל עמודה בס״מ
 * @param {any} schema @param {any[][][]} rows @param {{ header?: boolean, fit?: string | number | null, height?: number | null }} [look] height – גובה השורות
 * שאחרי הכותרת, במ״מ */
export function tableNode(schema, rows, { header = false, fit = null, height = null } = {}) {
  const colwidth = typeof fit === 'number' ? [Math.round(fit * 10 * MM)] : null
  const { nodes } = schema
  return nodes.table.createChecked(
    { fit: fit === 'contents' ? fit : null },
    rows.map((cells, r) =>
      nodes.table_row.create(
        { height: header && r === 0 ? null : height },
        cells.map(content => cellNode(schema, content, { colwidth }, header && r === 0))
      )
    )
  )
}

/** הטבלה מחליפה את הפסקה הריקה שבסמן; בתחילת פסקה היא נכנסת לפניה, ואחרת אחריה. הסמן עובר לתא הראשון.
 * before – פסקאות שנכנסות מעל הטבלה
 * @param {any} v @param {any} table @param {any[]} [before] */
export function placeTable(v, table, before = []) {
  const { doc, selection, schema } = v.state,
    { $to } = selection,
    tr = v.state.tr
  const gap = () => schema.nodes.paragraph.create({ id: newId() })
  const block = $to.depth ? $to.node(1) : null
  let at = $to.depth ? $to.after(1) : $to.pos,
    end = at
  if (block?.type.name === 'paragraph' && !block.content.size) at = $to.before(1)
  else if ($to.depth === 1 && selection.empty && $to.parentOffset === 0) end = at = $to.before(1)
  // שתי טבלאות צמודות מתאחדות ב־Word, ואחרי טבלה בסוף החיבור אין היכן להמשיך לכתוב
  const isTable = node => node?.type.name === 'table'
  const above = isTable(doc.resolve(at).nodeBefore) && !before.length ? [gap()] : [],
    next = doc.resolve(end).nodeAfter,
    below = !next || isTable(next) ? [gap()] : []
  const nodes = [...above, ...before, table, ...below]
  tr.replaceWith(at, end, nodes)
  const start = at + [...above, ...before].reduce((sum, n) => sum + n.nodeSize, 0)
  tr.setSelection(TextSelection.create(tr.doc, start + 4))
  return commit(v, tr)
}
