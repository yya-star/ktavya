// @ts-check
// סגנונות טבלה: בחירת סגנון, האפשרויות שלו (כותרת, סיכום, פסים, עמודות קצה) וניקוי. הנתונים – doc/tablelooks.js
import { lookText, readLook } from '../doc/tablelooks.js'
import { EDGE_ICONS } from '../ui/shell/ribbon/edgeicons.js'
import { def, V } from './registry.js'
import { inTable, tableAt } from './tablecontext.js'
import { commit } from './transaction.js'
import { docState } from '../ctx/doc.js'
import { STYLE_GAPS } from '../io/export/docxtablestyle.js'
import { tableFaces } from '../doc/tableface.js'

/** הסגנון של הטבלה שבה הסמן @param {any} [state] */
export const lookNow = (state = V()?.state) => {
  const table = state && tableAt(state)
  if (!table) return null
  const { look, face } = table.node.attrs
  // סגנון שבא עם קובץ Word: אין לו מקום בגלריה, והאפשרויות שלו כן מוצגות
  return face && !look ? { look: null, parts: new Set(face.parts) } : readLook(look)
}
/** קובץ Word שנשמר מחיבור של רושם: צבע האותיות של הסגנון כתוב בו בטקסט עצמו, ויורד יחד עם הסגנון (לבן על רקע שירד
 * לא נראה) @param {any} tr @param {any} ctx */
function dropInk(tr, { node, grid, start }) {
  if (!docState.tab?.wordPkg || node.attrs.face) return tr
  const { bold, color } = tr.doc.type.schema.marks
  for (const [cell, { ink, bold: strong }] of tableFaces(node, grid) || [])
    if (ink)
      cell.node.descendants((n, at) => {
        const mark = n.isText && color.isInSet(n.marks)
        if (!mark || mark.attrs.color?.toLowerCase() !== ink) return
        const from = start + cell.pos + 1 + at
        tr.removeMark(from, from + n.nodeSize, mark)
        if (strong) tr.removeMark(from, from + n.nodeSize, bold)
      })
  return tr
}
/** הסגנון, ובמסמך Word גם ריווח הפסקאות שהוא קובע @param {string} look */
const styled = look => ({ look, face: null, ...(docState.meta?.word && { gaps: STYLE_GAPS }) })
const setLook = (v, ctx, look) =>
  // צורת הגבולות שנבחרה קודם לכל הטבלה מפנה מקום לסגנון; מה שנקבע לתאים נשאר
  commit(
    v,
    dropInk(v.state.tr, ctx).setNodeMarkup(ctx.pos, null, { ...ctx.node.attrs, ...styled(look), borders: null })
  )

/** @param {string} id */
export const applyLook = id => inTable((v, ctx) => setLook(v, ctx, lookText(id, lookNow(v.state)?.parts)))()

/** האפשרויות, בסדר של Word */
export const LOOK_OPTIONS = [
  ['header', 'שורת כותרת', 'מדגיש את השורה הראשונה'],
  ['total', 'שורת סיכום', 'מדגיש את השורה האחרונה'],
  ['rows', 'שורות בפסים', 'רקע לשורה אחת מכל שתיים'],
  ['first', 'עמודה ראשונה', 'מדגיש את העמודה הראשונה'],
  ['last', 'עמודה אחרונה', 'מדגיש את העמודה האחרונה'],
  ['cols', 'עמודות בפסים', 'רקע לעמודה אחת מכל שתיים']
]
// בטבלה בלי סגנון האפשרות מוחלת על סגנון הרשת, שנראה כמו טבלה רגילה
const toggle = part =>
  inTable((v, ctx) => {
    const now = lookNow(v.state),
      parts = new Set(now?.parts)
    if (!parts.delete(part)) parts.add(part)
    const { face } = ctx.node.attrs
    if (face && !now?.look)
      return commit(v, v.state.tr.setNodeAttribute(ctx.pos, 'face', { ...face, parts: [...parts] }))
    const text = lookText(now?.look?.id || 'grid', parts)
    return commit(v, dropInk(v.state.tr, ctx).setNodeMarkup(ctx.pos, null, { ...ctx.node.attrs, ...styled(text) }))
  })
for (const [part, name, desc] of LOOK_OPTIONS)
  def('table_opt_' + part, 'סגנון טבלה: ' + name, 'טבלה', toggle(part), {
    short: name,
    desc,
    icon: EDGE_ICONS[part],
    active: state => !!lookNow(state)?.parts.has(part)
  })

def(
  'table_styles',
  'סגנונות טבלה…',
  'טבלה',
  inTable(v => {
    const { state } = v
    import('../ui/dialogs/tablestyles.js').then(m => m.tableStylesDialog(lookNow(state)))
    return true
  }),
  { icon: EDGE_ICONS.styles, short: 'סגנונות טבלה', desc: 'מראה מוכן לכל הטבלה: כותרת, פסים וקווים' }
)
def(
  'table_look_clear',
  'ניקוי עיצוב הטבלה',
  'טבלה',
  inTable((v, ctx) => {
    const { node, pos, grid, start } = ctx,
      tr = dropInk(v.state.tr, ctx)
    // סגנון שבא עם הקובץ ואין לו צבעים וקווים נשאר בו, ואיתו הריווח שלו
    const gaps = node.attrs.look || node.attrs.face ? null : node.attrs.gaps
    tr.setNodeMarkup(pos, null, { ...node.attrs, look: null, face: null, borders: null, gaps })
    for (const cell of grid.cells) {
      const { attrs } = cell.node
      if (attrs.edges || attrs.background)
        tr.setNodeMarkup(start + cell.pos, null, { ...attrs, edges: null, background: null })
    }
    return tr.doc.eq(v.state.doc) ? true : commit(v, tr)
  }),
  { icon: EDGE_ICONS.clear, desc: 'מסיר את הסגנון, הגבולות והרקעים. הטקסט ועיצובו נשארים' }
)
