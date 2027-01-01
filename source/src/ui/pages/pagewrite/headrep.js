// שורת כותרת של טבלה שחוזרת בראש כל עמוד בפריסת הדפסה – עותק של שורות הכותרת בתוך גבול העמוד (tr.pw-w.pw-row)
import { docState } from '../../../ctx/doc.js'
import { services } from '../../../ctx/services.js'
import { el } from '../../../util.js'
import { headRows } from './shared.js'

/** @type {WeakMap<Element, { sig: string, widths: number[] }>} */
const known = new WeakMap()

/** רוחב הטורים של הטבלה, באחוזים
 * @param {HTMLTableElement} table @param {string} sig @param {HTMLTableRowElement[]} rows */
function columnWidths(table, sig, rows) {
  if (!table.getClientRects().length) {
    // בכתיבה בחיבור גדול עמודים רחוקים מוסתרים (near.js), ורוחב הטורים שלהם לא השתנה
    const old = known.get(table)
    if (old?.sig === sig) return old.widths
    services.pageWrite?.near.release()
  }
  // A merged heading may have one cell above several columns. Prefer a row
  // with unmerged cells, otherwise divide each measured span across its columns.
  const sample = rows.find(r => [...r.cells].every(c => c.colSpan === 1 && c.rowSpan === 1)) || rows[0],
    cells = [...sample.cells].flatMap(c => Array(c.colSpan).fill(c.getBoundingClientRect().width / c.colSpan)),
    sum = cells.reduce((a, b) => a + b, 0) || 1,
    widths = cells.map(w => (w / sum) * 100)
  known.set(table, { sig, widths })
  return widths
}

export function headCopy(pos) {
  const info = headRows(docState.view.state.doc, pos)
  if (!info) return null
  const tbl = docState.view.nodeDOM(info.tablePos)
  const table = tbl?.matches?.('table') ? tbl : tbl?.querySelector?.('table')
  if (!table) return null
  const original = [...table.rows].filter(r => !r.classList.contains('pw-w'))
  const rows = original.slice(0, info.count)
  if (rows.length !== info.count) return null
  const widths = columnWidths(table, info.sig, original)
  const copy = el(
    'table',
    {
      class: 'pw-headrep ' + table.className,
      'aria-hidden': 'true',
      'data-borders': table.dataset.borders || null,
      style: { border: table.style.border, direction: table.style.direction }
    },
    el('colgroup', {}, ...widths.map(w => el('col', { style: { width: w + '%' } }))),
    el(
      'tbody',
      {},
      ...rows.map(r => {
        const c = r.cloneNode(true)
        c.querySelectorAll('[contenteditable]').forEach(e => e.removeAttribute('contenteditable'))
        return c
      })
    )
  )
  return copy
}
