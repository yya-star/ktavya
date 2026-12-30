// @ts-check
// מאפייני טבלה: כל המידות והאפשרויות של הטבלה, השורה, העמודה והתא בחלון אחד. כל השינויים הם פעולה אחת לביטול
import { rowsStep } from '../editor/rowheight.js'
import { shownWidths, widthsStep } from '../editor/tablewidth.js'
import { scaled } from '../doc/tablegrid.js'
import { tableHeaderCount } from '../doc/tableheaders.js'
import { cleanHeight } from '../doc/tablesize.js'
import { cleanIndent } from '../doc/tableattrs.js'
import { cleanPad, same } from '../doc/tableedges.js'
import { MM } from '../util.js'
import { stop } from '../ui/dialogs/actionForm.js'
import { TABLE_ICONS } from '../ui/shell/ribbon/tableicons.js'
import { EDGE_ICONS } from '../ui/shell/ribbon/edgeicons.js'
import { def } from './registry.js'
import { inTable } from './tablecontext.js'
import { selectedCells } from './tablelook.js'
import { headersStep } from './tables.js'
import { columnsStep, fitOf, fitStep, setFit, sizesNow } from './tablesize.js'
import { commit, stillSelected } from './transaction.js'

const CM = MM * 10
const range = (from, to) => Array.from({ length: to - from }, (_, i) => from + i)

/** מה שמוצג בחלון */
function read(v, { node, pos, rect, grid }) {
  const sizes = sizesNow(v),
    row = node.child(rect.top).attrs,
    cells = selectedCells(v.state)
  return {
    fit: fitOf(node),
    total: Math.round((shownWidths(v, pos).reduce((a, b) => a + b, 0) / CM) * 100) / 100,
    align: node.attrs.align || 'start',
    height: sizes?.height || null,
    rule: row.rule || 'least',
    split: row.split,
    header: tableHeaderCount(node) >= rect.bottom,
    column: sizes?.width ?? null,
    valign: cells[0]?.node.attrs.valign || 'top',
    turn: cells[0]?.node.attrs.turn || 'none',
    pad: cleanPad(cells[0]?.node.attrs.pad),
    tablePad: cleanPad(node.attrs.pad),
    dir: node.attrs.dir || 'rtl',
    indent: (node.attrs.indent || 0) / 10,
    rows: [rect.top + 1, rect.bottom, grid.height],
    columns: [rect.left + 1, rect.right, grid.width]
  }
}

/** רק מה שהמשתמש שינה נכתב, כדי ששורות ועמודות שונות שנבחרו יחד לא ישתוו בלי כוונה
 * @param {any} v @param {any} ctx @param {any} was @param {any} now */
function write(v, { pos, rect }, was, now) {
  const { tr } = v.state,
    changed = key => now[key] !== was[key]
  const rows = {}
  if (changed('height')) rows.height = now.height && cleanHeight(now.height * 10)
  if (changed('rule')) rows.rule = now.rule === 'exact' ? 'exact' : null
  if (changed('split')) rows.split = now.split
  if (rows.height === null && now.height) return stop('גובה השורה: מ־0.2 עד 25 ס״מ.')
  if (now.rule === 'exact' && !now.height) return stop('כדי לקבוע גובה מדויק יש לכתוב את הגובה.')
  if (changed('fit')) fitStep(v, tr, pos, now.fit)
  if (now.fit === 'fixed' && changed('total') && now.total)
    setFit(widthsStep(tr, pos, scaled(shownWidths(v, pos), now.total * CM)), pos, null)
  // טבלה ברוחב הדף שמקבלת הזחה מצטמצמת לרוחב שנשאר, גם ב־Word
  if (was.fit === 'window' && now.fit === 'window' && now.align === 'start' && now.indent && changed('indent')) {
    const room = Math.max(1, was.total + was.indent - now.indent)
    setFit(widthsStep(tr, pos, scaled(shownWidths(v, pos), room * CM)), pos, null)
  }
  if (changed('column') && now.column) columnsStep(v, tr, pos, range(rect.left, rect.right), now.column)
  rowsStep(tr, pos, range(rect.top, rect.bottom), rows)
  if (changed('header')) headersStep(tr, pos, now.header ? rect.bottom : rect.top)
  const cell = {}
  if (changed('valign')) cell.valign = now.valign === 'top' ? null : now.valign
  if (changed('turn')) cell.turn = now.turn === 'none' ? null : now.turn
  const pad = cleanPad(now.pad),
    tablePad = cleanPad(now.tablePad)
  if (!same(pad, was.pad)) cell.pad = pad
  const look = {}
  if (changed('align')) look.align = now.align === 'start' ? null : now.align
  if (changed('dir')) look.dir = now.dir === 'ltr' ? 'ltr' : null
  if (changed('indent')) look.indent = cleanIndent(now.indent * 10)
  if (!same(tablePad, was.tablePad)) look.pad = tablePad
  if (Object.keys(cell).length)
    for (const { pos: at } of selectedCells(v.state))
      tr.setNodeMarkup(at, null, { ...tr.doc.nodeAt(at).attrs, ...cell })
  if (Object.keys(look).length) tr.setNodeMarkup(pos, null, { ...tr.doc.nodeAt(pos).attrs, ...look })
  return tr.docChanged ? commit(v, tr) : true
}

/** @param {number} [tab] הלשונית שנפתחת */
const open = (tab = 0) =>
  inTable((v, ctx) => {
    const { state } = v,
      was = read(v, ctx)
    import('../ui/dialogs/tableprops.js').then(m =>
      m.tablePropsDialog(
        was,
        now =>
          stillSelected(v, state) ? write(v, ctx, was, now) : stop('הבחירה השתנתה. יש להציב את הסמן בטבלה מחדש.'),
        tab
      )
    )
    return true
  })
def('table_props', 'מאפייני טבלה…', 'טבלה', open(), {
  icon: TABLE_ICONS.properties,
  desc: 'רוחב, יישור, כיוון, גובה שורה, שוליים ושורות כותרת'
})
def('table_margins', 'שולי התא…', 'טבלה', open(3), {
  icon: EDGE_ICONS.margins,
  desc: 'המרחק בין הטקסט לגבולות התא, בתאים שנבחרו או בכל הטבלה'
})
