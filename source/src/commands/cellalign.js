// @ts-check
// מיקום הטקסט בתאים שנבחרו: תשעת המקומות של Word (למעלה/באמצע/למטה × ימין/מרכז/שמאל), וכיוון הטקסט
import { EDGE_ICONS, alignIcon } from '../ui/shell/ribbon/edgeicons.js'
import { def } from './registry.js'
import { inTable } from './tablecontext.js'
import { selectedCells } from './tablelook.js'
import { commit } from './transaction.js'

const ROWS = [
  ['top', 'למעלה'],
  ['middle', 'באמצע'],
  ['bottom', 'למטה']
]
const COLUMNS = [
  ['right', 'לימין'],
  ['center', 'למרכז'],
  ['left', 'לשמאל']
]
const cellsNow = state => (state ? selectedCells(state) : [])
const placed = (cells, valign, align) =>
  !!cells.length &&
  cells.every(
    ({ node }) => (node.attrs.valign || 'top') === valign && node.content.content.every(p => p.attrs.align === align)
  )

const place = (valign, align) =>
  inTable(v => {
    const { tr } = v.state
    for (const { node, pos } of selectedCells(v.state)) {
      const value = valign === 'top' ? null : valign
      if (node.attrs.valign !== value) tr.setNodeMarkup(pos, null, { ...node.attrs, valign: value })
      node.forEach((p, offset) => {
        if (p.attrs.align !== align) tr.setNodeMarkup(pos + 1 + offset, null, { ...p.attrs, align })
      })
    }
    return tr.docChanged ? commit(v, tr) : true
  })

/** הפקודות, שורה אחרי שורה, מימין לשמאל */
export const CELL_PLACES = ROWS.flatMap(([valign, up]) =>
  COLUMNS.map(([align, side]) => {
    const id = `table_place_${valign}_${align}`
    def(id, `טקסט בתא: ${up} ${side}`, 'טבלה', place(valign, align), {
      icon: alignIcon(valign, align),
      short: `${up} ${side}`,
      active: state => placed(cellsNow(state), valign, align)
    })
    return id
  })
)

// כמו ב־Word: כל לחיצה עוברת לכיוון הבא
const NEXT = { '': 'down', down: 'up', up: null }
def(
  'table_turn',
  'כיוון הטקסט בתא',
  'טבלה',
  inTable(v => {
    const cells = selectedCells(v.state),
      turn = NEXT[cells[0]?.node.attrs.turn || ''],
      { tr } = v.state
    for (const { node, pos } of cells) tr.setNodeMarkup(pos, null, { ...node.attrs, turn })
    return tr.docChanged ? commit(v, tr) : true
  }),
  { icon: EDGE_ICONS.turn, short: 'כיוון הטקסט', desc: 'מאוזן, מלמעלה למטה, מלמטה למעלה – לפי הסדר' }
)
