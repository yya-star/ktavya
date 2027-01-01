// שורת כותרת של טבלה שחוזרת בראש כל עמוד בפריסת הדפסה – עותק של שורות הכותרת בתוך גבול העמוד (tr.pw-w.pw-row)
import { docState } from '../../../ctx/doc.js'
import { services } from '../../../ctx/services.js'
import { el } from '../../../util.js'
import { headRows } from './shared.js'

export function headCopy(pos) {
  const info = headRows(docState.view.state.doc, pos)
  if (!info) return null
  const tbl = docState.view.nodeDOM(info.tablePos)
  const table = tbl?.matches?.('table') ? tbl : tbl?.querySelector?.('table')
  if (!table) return null
  if (!table.getClientRects().length) services.pageWrite?.near.release()
  const original = [...table.rows].filter(r => !r.classList.contains('pw-w'))
  const rows = original.slice(0, info.count)
  if (rows.length !== info.count) return null
  // A merged heading may have one cell above several columns. Prefer a row
  // with unmerged cells, otherwise divide each measured span across its columns.
  const sample = original.find(r => [...r.cells].every(c => c.colSpan === 1 && c.rowSpan === 1)) || rows[0]
  const cells = [...sample.cells].flatMap(c => Array(c.colSpan).fill(c.getBoundingClientRect().width / c.colSpan))
  const sum = cells.reduce((a, b) => a + b, 0) || 1
  const copy = el(
    'table',
    {
      class: 'pw-headrep ' + table.className,
      'aria-hidden': 'true',
      'data-borders': table.dataset.borders || null,
      style: { border: table.style.border, direction: table.style.direction }
    },
    el('colgroup', {}, ...cells.map(w => el('col', { style: { width: (w / sum) * 100 + '%' } }))),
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
