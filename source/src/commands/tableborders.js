// @ts-check
// גבולות של תאים, כמו ב־Word: קודם בוחרים "עט" (סוג הקו, עובי וצבע), ואז את הצדדים. הקו נקבע גם לתא השכן, כדי
// שלא יישאר מתחתיו קו אחר. גבולות לכל הטבלה בבת אחת – tablelook.js
import { cleanEdges, lineOf, SIDES } from '../doc/tableedges.js'
import { facing, neighbours } from '../doc/tableface.js'
import { userPrefs } from '../ctx/prefs.js'
import { painting, setPainting } from '../editor/borderpainter.js'
import { stop } from '../ui/dialogs/actionForm.js'
import { EDGE_ICONS } from '../ui/shell/ribbon/edgeicons.js'
import { def, V } from './registry.js'
import { inTable, NO_TABLE, tableAt } from './tablecontext.js'
import { noFill } from './tablelook.js'
import { canWrite, commit, stillSelected } from './transaction.js'

/** העט: style 'none' מוחק קווים. נשמר עד סגירת התוכנה */
export const pen = { style: 'single', width: 0.5, color: '#000000' }
export const penLine = ({ style, width, color } = pen) => (style === 'none' ? 'none' : lineOf(style, width, color))

/** @typedef {Partial<Record<'top' | 'bottom' | 'start' | 'end' | 'h' | 'v' | 'down' | 'up', string | null>>} Choice
 *  קו לכל צד של הבחירה; h ו־v – הקווים שבתוכה. null – הקו חוזר להיות לפי הטבלה */

const edgeOf = (cell, side, rect, choice) => {
  const inside = {
    top: cell.row > rect.top,
    bottom: cell.row + cell.rowspan < rect.bottom,
    start: cell.col > rect.left,
    end: cell.col + cell.colspan < rect.right
  }[side]
  return choice[inside ? (side === 'top' || side === 'bottom' ? 'h' : 'v') : side]
}

/** הצדדים ש־choice קובע, לכל תא שהם משנים. קו שנקבע נקבע גם לשכן שמעבר לו
 * @param {any} grid @param {any} rect @param {Choice} choice @returns {Map<any, Record<string, string | null>>} */
function changesFor(grid, rect, choice) {
  const changes = new Map(),
    set = (cell, side, line) => changes.set(cell, { ...changes.get(cell), [side]: line })
  for (const cell of grid.within(rect)) {
    for (const side of SIDES) {
      const line = edgeOf(cell, side, rect, choice)
      if (line === undefined) continue
      set(cell, side, line)
      for (const other of neighbours(grid, cell, side)) {
        const [size, at] = side === 'top' || side === 'bottom' ? ['colspan', 'col'] : ['rowspan', 'row']
        // לשכן ארוך יותר יש קו גם ליד תאים אחרים, ולכן הוא נשאר כמו שהוא
        if (other[at] >= cell[at] && other[at] + other[size] <= cell[at] + cell[size]) set(other, facing[side], line)
      }
    }
    // אלכסון שאין לו קו לא נרשם, כי אין מתחתיו קו של הטבלה
    for (const side of ['down', 'up'])
      if (choice[side] !== undefined) set(cell, side, choice[side] === 'none' ? null : choice[side])
  }
  return changes
}

/** @param {any} tr @param {{ grid: any, rect: any, start: number }} ctx @param {Choice} choice */
export function edgesStep(tr, { grid, rect, start }, choice) {
  for (const [cell, sides] of changesFor(grid, rect, choice)) {
    const at = start + cell.pos,
      { attrs } = tr.doc.nodeAt(at),
      edges = cleanEdges({ ...attrs.edges, ...sides })
    if (JSON.stringify(edges) !== JSON.stringify(attrs.edges)) tr.setNodeMarkup(at, null, { ...attrs, edges })
  }
  return tr
}

const ALL = ['top', 'bottom', 'start', 'end', 'h', 'v']
/** לחיצה שנייה על אותו גבול מסירה אותו, כמו ב־Word @param {(ltr: boolean) => string[]} sides */
const drawEdges = sides =>
  inTable((v, ctx) => {
    const chosen = sides(ctx.node.attrs.dir === 'ltr'),
      choiceOf = line => Object.fromEntries(chosen.map(side => [side, line])),
      line = penLine()
    let tr = edgesStep(v.state.tr, ctx, choiceOf(line))
    if (!tr.docChanged && line !== 'none') tr = edgesStep(v.state.tr, ctx, choiceOf('none'))
    return tr.docChanged ? commit(v, tr) : true
  })
/** @type {[string, string, (ltr: boolean) => string[]][]} */
const EDGE_COMMANDS = [
  ['bottom', 'גבול תחתון', () => ['bottom']],
  ['top', 'גבול עליון', () => ['top']],
  ['right', 'גבול ימני', ltr => [ltr ? 'end' : 'start']],
  ['left', 'גבול שמאלי', ltr => [ltr ? 'start' : 'end']],
  ['all', 'כל הגבולות', () => ALL],
  ['outside', 'גבולות חיצוניים', () => ['top', 'bottom', 'start', 'end']],
  ['inside', 'גבולות פנימיים', () => ['h', 'v']],
  ['insideh', 'גבול אופקי פנימי', () => ['h']],
  ['insidev', 'גבול אנכי פנימי', () => ['v']],
  ['down', 'קו אלכסוני יורד', () => ['down']],
  ['up', 'קו אלכסוני עולה', () => ['up']]
]
for (const [id, name, sides] of EDGE_COMMANDS)
  def('table_edge_' + id, 'טבלה: ' + name, 'טבלה', drawEdges(sides), { icon: EDGE_ICONS[id], short: name })
def(
  'table_edge_none',
  'טבלה: ללא גבול',
  'טבלה',
  inTable((v, ctx) => {
    const choice = Object.fromEntries([...ALL, 'down', 'up'].map(side => [side, 'none']))
    const tr = edgesStep(v.state.tr, ctx, choice)
    return tr.docChanged ? commit(v, tr) : true
  }),
  { icon: EDGE_ICONS.none, short: 'ללא גבול' }
)

// ---------- חלון הגבולות וההצללה ----------
const dialog = inTable((v, ctx) => {
  const { state } = v
  import('../ui/dialogs/tableborders.js').then(m =>
    m.tableBordersDialog(ctx, (choice, fill, whole) => {
      if (!stillSelected(v, state)) return stop('הבחירה השתנתה. יש להציב את הסמן בטבלה מחדש.')
      const { grid } = ctx,
        rect = whole ? { top: 0, left: 0, bottom: grid.height, right: grid.width } : ctx.rect,
        tr = edgesStep(v.state.tr, { ...ctx, rect }, choice)
      if (fill !== undefined)
        for (const cell of grid.within(rect)) {
          const at = ctx.start + cell.pos
          tr.setNodeMarkup(at, null, { ...tr.doc.nodeAt(at).attrs, background: fill || noFill(ctx.node) })
        }
      return tr.docChanged ? commit(v, tr) : true
    })
  )
  return true
})
def('table_borders_dialog', 'גבולות והצללה בטבלה…', 'טבלה', dialog, {
  icon: EDGE_ICONS.dialog,
  short: 'גבולות והצללה',
  desc: 'סוג הקו, עובי, צבע וצדדים, עם תצוגה מקדימה'
})

// ---------- ציור גבולות בלחיצה ----------
def(
  'table_border_paint',
  'מברשת גבולות',
  'טבלה',
  () => {
    const v = V()
    if (!canWrite(v)) return false
    if (!painting() && !tableAt(v.state)) return stop(NO_TABLE)
    setPainting(v, painting() ? null : { line: penLine, step: edgesStep })
    v.focus()
    return true
  },
  {
    icon: EDGE_ICONS.paint,
    active: () => painting(),
    desc: 'לחיצה ליד קו של תא מציירת אותו לפי העט שנבחר. Esc – סיום'
  }
)

// ---------- קווי רשת ----------
export const showGridlines = () =>
  document.body.classList.toggle('no-gridlines', userPrefs.prefs.tableGridlines === false)
def(
  'table_gridlines',
  'הצגת קווי רשת',
  'טבלה',
  () => {
    userPrefs.prefs.tableGridlines = userPrefs.prefs.tableGridlines === false
    userPrefs.savePrefs()
    showGridlines()
    return true
  },
  {
    icon: EDGE_ICONS.gridlines,
    active: () => userPrefs.prefs.tableGridlines !== false,
    desc: 'קווים מקווקווים על המסך במקום שאין בו גבול. הם אינם מודפסים'
  }
)
