// @ts-check
// נוסחה בתא: סכום, ממוצע, ספירה ועוד על התאים שמעל, מתחת או לצד התא. התוצאה נכנסת כטקסט רגיל
import { calculate, numbersAt, readNumber, showNumber } from '../doc/tableformula.js'
import { stop } from '../ui/dialogs/actionForm.js'
import { formulaDialog } from '../ui/dialogs/tableformula.js'
import { TABLE_ICONS } from '../ui/shell/ribbon/tableicons.js'
import { def } from './registry.js'
import { inTable } from './tablecontext.js'
import { commit, stillSelected } from './transaction.js'

// תא ריק או תא שיש בו רק מספר (תוצאה קודמת) מקבל את התוצאה במקום מה שבו; בתא עם טקסט היא נכנסת בסמן
function writeResult(v, { start, anchor }, text) {
  const { state } = v,
    first = anchor.node.firstChild,
    from = start + anchor.pos + 2
  const whole = anchor.node.childCount === 1 && (!first.content.size || readNumber(first.textContent) !== null)
  return commit(v, whole ? state.tr.insertText(text, from, from + first.content.size) : state.tr.insertText(text))
}

const formula = inTable((v, ctx) => {
  const { state } = v,
    { grid, anchor } = ctx
  if (ctx.anchor !== ctx.head) return stop('יש להציב את הסמן בתא אחד, שבו תופיע התוצאה.')
  const numbers = side => numbersAt(grid, anchor, side)
  formulaDialog(
    {
      side: ['ABOVE', 'RIGHT', 'LEFT', 'BELOW'].find(side => numbers(side).length) || 'ABOVE',
      numbers
    },
    ({ name, side, format }) => {
      if (!stillSelected(v, state)) return stop('הבחירה השתנתה. יש להציב את הסמן בתא מחדש.')
      const value = calculate(name, numbers(side))
      return value === null ? stop('אין מספרים בתאים האלה.') : writeResult(v, ctx, showNumber(value, format))
    }
  )
  return true
})
def('table_formula', 'טבלה: נוסחה…', 'טבלה', formula, {
  icon: TABLE_ICONS.formula,
  short: 'נוסחה',
  desc: 'סכום, ממוצע, ספירה ועוד על התאים שמעל או לצד התא'
})
