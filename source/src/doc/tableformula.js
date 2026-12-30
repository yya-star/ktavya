// @ts-check
// חישוב על תאים בטבלה: קריאת המספרים שבתאים, הפעולות ותבניות המספר
import { tableHeaderCount } from './tableheaders.js'

const sum = list => list.reduce((a, b) => a + b, 0)
/** @type {Record<string, (list: number[]) => number>} */
const FUNCTIONS = {
  SUM: sum,
  AVERAGE: list => sum(list) / list.length,
  COUNT: list => list.length,
  MIN: list => Math.min(...list),
  MAX: list => Math.max(...list),
  PRODUCT: list => list.reduce((a, b) => a * b, 1)
}

/** המספר שכתוב בתא, או null. מתעלם מסימן מטבע, אחוז ומפריד אלפים; מספר בסוגריים או עם מינוס אחריו הוא שלילי
 * @param {string} text */
export function readNumber(text) {
  let s = text
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/ש[״"']?ח|[₪$€£%]/g, '')
    .replace(/[\s\u00a0]/g, '')
    .replace(/[\u2212\u2013]/g, '-')
  const bracket = /^\((.+)\)$/.exec(s)
  if (bracket) s = '-' + bracket[1]
  if (/^[^-]+-$/.test(s)) s = '-' + s.slice(0, -1)
  if (!/^[-+]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?$/.test(s) || !/\d/.test(s)) return null
  return Number(s.replace(/,/g, ''))
}

// הצעד בשורות ובעמודות; בטבלה עברית העמודה הראשונה היא הימנית
/** @type {Record<string, [number, number]>} */
const SIDES = { ABOVE: [-1, 0], BELOW: [1, 0], RIGHT: [0, -1], LEFT: [0, 1] }
/** המספרים שבתאים שבכיוון המבוקש, מהקרוב לרחוק. שורות הכותרת אינן נספרות. ימין ושמאל – כמו שרואים בטבלה עברית
 * @param {import('./tablegrid.js').TableGrid} grid @param {import('./tablegrid.js').GridCell} cell @param {string} side */
export function numbersAt(grid, cell, side) {
  const [down, over] = SIDES[side]
  const first = tableHeaderCount(grid.table),
    seen = new Set([cell]),
    out = []
  for (let r = cell.row, c = cell.col; ;) {
    r += down
    c += over
    const at = grid.at(r, c)
    if (!at) return out
    if (seen.has(at) || at.row < first) continue
    seen.add(at)
    const value = readNumber(at.node.textContent)
    if (value !== null) out.push(value)
  }
}

/** תבניות המספר, כמו ב־Word */
export const NUMBER_FORMATS = ['general', '#,##0', '#,##0.00', '0', '0.00', '0%', '₪ #,##0.00']
/** @param {number} value @param {string} format */
export function showNumber(value, format) {
  if (format === 'general') return String(Number(value.toFixed(10)))
  const digits = format.includes('.00') ? 2 : 0
  const text = value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: format.includes(',')
  })
  if (format.endsWith('%')) return text + '%'
  return format.startsWith('₪') ? '₪ ' + text : text
}

/** @param {string} name @param {number[]} numbers @returns {number | null} */
export const calculate = (name, numbers) => (numbers.length || name === 'COUNT' ? FUNCTIONS[name](numbers) : null)
