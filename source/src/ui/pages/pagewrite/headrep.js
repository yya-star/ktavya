// שורת כותרת של טבלה שחוזרת בראש כל עמוד בפריסת הדפסה – עותק של שורות הכותרת בתוך גבול העמוד (tr.pw-w.pw-row)
import { docState } from '../../../ctx/doc.js'
import { el } from '../../../util.js'
import { headRows } from './shared.js'

export function headCopy(pos) {
  const info = headRows(docState.view.state.doc, pos)
  if (!info) return null
  const tbl = docState.view.nodeDOM(info.tablePos)
  const table = tbl?.matches?.('table') ? tbl : tbl?.querySelector?.('table')
  if (!table) return null
  const rows = [...table.rows].filter(r => !r.classList.contains('pw-w')).slice(0, info.count)
  if (rows.length !== info.count) return null
  const cells = [...rows[0].cells].map(c => c.getBoundingClientRect().width)
  const sum = cells.reduce((a, b) => a + b, 0) || 1
  const copy = el(
    'table',
    { class: 'pw-headrep ' + table.className, 'aria-hidden': 'true' },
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
