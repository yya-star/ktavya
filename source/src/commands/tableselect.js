// @ts-check
// תפריט "בחירה" של טבלה: תא, עמודה, שורה או כל הטבלה. בחירה של כמה תאים מתרחבת לכל השורות או העמודות שלה.
import { cellSelection } from '../editor/cellselection.js'
import { TABLE_ICONS } from '../ui/shell/ribbon/tableicons.js'
import { def } from './registry.js'
import { inTable } from './tablecontext.js'

/** @param {(rect: any, grid: any) => any} area המלבן שנבחר */
const select = area =>
  inTable((v, { grid, rect, start }) => {
    const cells = grid.within(grid.whole(area(rect, grid)))
    const { doc, tr } = v.state
    v.dispatch(tr.setSelection(cellSelection(doc, start + cells[0].pos, start + cells.at(-1).pos)))
    v.focus()
    return true
  })

def(
  'table_select_cell',
  'טבלה: בחירת תא',
  'טבלה',
  select(rect => rect),
  { icon: TABLE_ICONS.selectCell, short: 'בחירת תא' }
)
def(
  'table_select_col',
  'טבלה: בחירת עמודה',
  'טבלה',
  select((rect, grid) => ({ ...rect, top: 0, bottom: grid.height })),
  { icon: TABLE_ICONS.selectColumn, short: 'בחירת עמודה' }
)
def(
  'table_select_row',
  'טבלה: בחירת שורה',
  'טבלה',
  select((rect, grid) => ({ ...rect, left: 0, right: grid.width })),
  { icon: TABLE_ICONS.selectRow, short: 'בחירת שורה' }
)
def(
  'table_select_all',
  'טבלה: בחירת הטבלה',
  'טבלה',
  select((_, grid) => ({ top: 0, left: 0, bottom: grid.height, right: grid.width })),
  { icon: TABLE_ICONS.selectTable, short: 'בחירת הטבלה' }
)
