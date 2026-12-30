// @ts-check
// חלון הנוסחה בתא של טבלה
import { calculate, NUMBER_FORMATS, showNumber } from '../../doc/tableformula.js'
import { el } from '../../util.js'
import { box, hint, row, sel } from './actionForm.js'

const NAMES = [
  ['SUM', 'סכום (SUM)'],
  ['AVERAGE', 'ממוצע (AVERAGE)'],
  ['COUNT', 'ספירה (COUNT)'],
  ['MIN', 'הקטן ביותר (MIN)'],
  ['MAX', 'הגדול ביותר (MAX)'],
  ['PRODUCT', 'מכפלה (PRODUCT)']
]
const SIDES = [
  ['ABOVE', 'שמעל התא (ABOVE)'],
  ['BELOW', 'שמתחת לתא (BELOW)'],
  ['RIGHT', 'שמימין לתא (RIGHT)'],
  ['LEFT', 'שמשמאל לתא (LEFT)']
]

/** @param {{ side: string, numbers: (side: string) => number[] }} cells
 * @param {(choice: { name: string, side: string, format: string }) => boolean} apply */
export function formulaDialog({ side, numbers }, apply) {
  const result = el('output', { class: 'tc-result', dir: 'ltr' })
  const show = () => {
    const list = numbers(sides.value),
      value = calculate(names.value, list)
    result.textContent = value === null ? '–' : showNumber(value, formats.value)
    used.textContent = list.length ? 'מספרים שנמצאו: ' + list.length : 'אין מספרים בתאים האלה'
  }
  const used = el('span', { class: 'tc-used' })
  const names = sel(NAMES, 'SUM', show),
    sides = sel(SIDES, side, show),
    formats = sel(
      NUMBER_FORMATS.map(f => [f, f === 'general' ? 'רגיל' : showNumber(1234.5, f)]),
      'general',
      show
    )
  show()
  box(
    'נוסחה',
    el(
      'div',
      {},
      el(
        'div',
        { class: 'frm' },
        ...row('חישוב', names),
        ...row('על התאים', sides),
        ...row('תבנית המספר', formats),
        ...row('תוצאה', el('span', { class: 'tc-line' }, result, used))
      ),
      hint('התוצאה נכתבת בתא כטקסט רגיל. אם המספרים משתנים יש להפעיל את הנוסחה שוב.')
    ),
    'הוספה',
    () => apply({ name: names.value, side: sides.value, format: formats.value })
  )
}
