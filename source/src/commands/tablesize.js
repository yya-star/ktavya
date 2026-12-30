// @ts-check
// מידות הטבלה: התאמה אוטומטית, רוחב עמודות, גובה שורות ופיזור שווה. המידות מוצגות בכל התצוגות לפי doc/tablesize.js
import { shownWidths, widthsStep } from '../editor/tablewidth.js'
import { rowsStep } from '../editor/rowheight.js'
import { cleanHeight } from '../doc/tablesize.js'
import { MM } from '../util.js'
import { stop } from '../ui/dialogs/actionForm.js'
import { TABLE_ICONS } from '../ui/shell/ribbon/tableicons.js'
import { def } from './registry.js'
import { inTable, tableAt, tableContext } from './tablecontext.js'
import { commit } from './transaction.js'

const CM = MM * 10
const range = (from, to) => Array.from({ length: to - from }, (_, i) => from + i)
const send = (v, tr) => (tr.docChanged ? commit(v, tr) : true)

// ---------- שינויים שאפשר לצרף לפעולה אחת (גם חלון המאפיינים משתמש בהם) ----------
export function setFit(tr, pos, fit) {
  const { attrs } = tr.doc.nodeAt(pos)
  return attrs.fit === fit ? tr : tr.setNodeMarkup(pos, null, { ...attrs, fit })
}
/** @param {any} v @param {any} tr @param {number} pos @param {'contents' | 'window' | 'fixed'} kind */
export function fitStep(v, tr, pos, kind) {
  if (kind === 'contents') return setFit(widthsStep(tr, pos, null), pos, 'contents')
  if (fitOf(v.state.doc.nodeAt(pos)) !== kind) widthsStep(tr, pos, shownWidths(v, pos))
  return setFit(tr, pos, kind === 'window' ? 'window' : null)
}
/** רוחב קבוע בס״מ לעמודות; שאר העמודות נשארות כמו שהן מוצגות
 * @param {any} v @param {any} tr @param {number} pos @param {number[]} columns @param {number} cm */
export function columnsStep(v, tr, pos, columns, cm) {
  const widths = shownWidths(v, pos).map((w, i) => (columns.includes(i) ? cm * CM : w))
  return setFit(widthsStep(tr, pos, widths), pos, null)
}

/** איך הטבלה מתאימה את הרוחב שלה עכשיו @returns {'contents' | 'window' | 'fixed'} */
export function fitOf(table) {
  if (table.attrs.fit) return table.attrs.fit
  let sized = false
  table.descendants(n => {
    sized ||= n.attrs.colwidth?.some(w => w > 0)
    return !sized && n.type.name === 'table_row'
  })
  return sized ? 'fixed' : 'window'
}

// ---------- מה מוצג בתיבות של הסרגל ובחלון: ערך אחד לכל הבחירה, או null כשהערכים שונים ----------
export function sizesNow(v) {
  const ctx = tableContext(v.state)
  if (!ctx) return null
  const same = values => (values.every(x => Math.abs(x - values[0]) < 0.05) ? Math.round(values[0] * 100) / 100 : null)
  const rows = range(ctx.rect.top, ctx.rect.bottom).map(r => ctx.node.child(r).attrs)
  return {
    height: same(rows.map(a => (a.height || 0) / 10)),
    width: same(
      shownWidths(v, ctx.pos)
        .slice(ctx.rect.left, ctx.rect.right)
        .map(w => w / CM)
    )
  }
}
/** @param {number | null} cm ריק או 0 – גובה לפי התוכן */
export function setRowHeight(cm) {
  return inTable((v, { pos, rect }) => {
    const height = cm ? cleanHeight(cm * 10) : null
    if (cm && !height) return stop('גובה השורה: מ־0.2 עד 25 ס״מ.')
    return send(v, rowsStep(v.state.tr, pos, range(rect.top, rect.bottom), { height }))
  })()
}
/** @param {number | null} cm */
export function setColumnWidth(cm) {
  return inTable((v, { pos, rect }) => {
    if (!cm || cm < 0.5 || cm > 50) return stop('רוחב העמודה: מ־0.5 עד 50 ס״מ.')
    return send(v, columnsStep(v, v.state.tr, pos, range(rect.left, rect.right), cm))
  })()
}

/** @type {Array<['contents' | 'window' | 'fixed', string, string, string]>} */
const FIT_COMMANDS = [
  ['contents', 'התאמה לתוכן', 'רוחב העמודות נקבע לפי מה שכתוב בהן, ומשתנה בזמן ההקלדה', TABLE_ICONS.fitContents],
  ['window', 'התאמה לרוחב הדף', 'הטבלה תופסת תמיד את כל רוחב הטקסט', TABLE_ICONS.fitWindow],
  ['fixed', 'רוחב עמודות קבוע', 'העמודות נשארות ברוחב שלהן גם כשהתוכן משתנה', TABLE_ICONS.fitFixed]
]
for (const [kind, name, desc, icon] of FIT_COMMANDS)
  def(
    'table_fit_' + kind,
    'טבלה: ' + name,
    'טבלה',
    inTable((v, { pos }) => send(v, fitStep(v, v.state.tr, pos, kind))),
    {
      icon,
      desc,
      active: state => {
        const table = tableAt(state)
        return !!table && fitOf(table.node) === kind
      }
    }
  )

// ---------- פיזור שווה: בין העמודות או השורות שנבחרו, ובלי בחירה – בכל הטבלה ----------
const chosen = (from, to, all) => (to - from > 1 ? range(from, to) : range(0, all))
def(
  'table_even',
  'פיזור עמודות',
  'טבלה',
  inTable((v, { pos, rect, grid }) => {
    const columns = chosen(rect.left, rect.right, grid.width),
      widths = shownWidths(v, pos),
      each = columns.reduce((sum, i) => sum + widths[i], 0) / columns.length
    const { fit } = v.state.doc.nodeAt(pos).attrs
    const tr = widthsStep(
      v.state.tr,
      pos,
      widths.map((w, i) => (columns.includes(i) ? each : w))
    )
    return send(v, setFit(tr, pos, fit === 'contents' ? null : fit))
  }),
  { icon: '⇹', desc: 'כל העמודות באותו רוחב' }
)
def(
  'table_even_rows',
  'פיזור שורות',
  'טבלה',
  inTable((v, { pos, rect, grid }) => {
    const rows = chosen(rect.top, rect.bottom, grid.height)
    let total = 0
    v.state.doc.nodeAt(pos).forEach((_, offset, i) => {
      if (rows.includes(i)) total += v.nodeDOM(pos + 1 + offset).offsetHeight
    })
    return send(v, rowsStep(v.state.tr, pos, rows, { height: cleanHeight(total / rows.length / MM) }))
  }),
  { icon: TABLE_ICONS.evenRows, desc: 'כל השורות באותו גובה' }
)

def(
  'table_row_split',
  'טבלה: שורה יכולה להימשך לעמוד הבא',
  'טבלה',
  inTable((v, { pos, rect, node }) => {
    const split = !node.child(rect.top).attrs.split
    return send(v, rowsStep(v.state.tr, pos, range(rect.top, rect.bottom), { split }))
  }),
  {
    icon: TABLE_ICONS.breakRow,
    short: 'שורה נמשכת לעמוד הבא',
    desc: 'בלי הסימון שורה שלא נכנסת עוברת שלמה לעמוד הבא',
    active: state => {
      const ctx = tableContext(state)
      return !!ctx?.node.child(ctx.rect.top).attrs.split
    }
  }
)
