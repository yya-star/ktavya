// @ts-check
// אילו בלוקים של שני המסמכים הם אותו בלוק. kind מפריד בין מה שאי אפשר להשוות בפנים: פסקה וכותרת, כותרות ברמות שונות,
// טבלאות במבנה שונה. תמונה, מפריד ומעבר הם אותו בלוק רק כשהם זהים, חוץ מהעיצוב.
import { matchBlocks, similarity } from '../../doc/matchblocks.js'
import { hashString } from '../../util.js'
import { isWhole } from '../track/marks.js'

/** @typedef {{ text: string, kind: string }} Unit */

const plain = ({ id, tc, ...attrs }) => attrs
// מה שמגדיר אובייקט שלם; שאר המאפיינים הם עיצוב
const IDENTITY = {
  image: a => hashString(a.src) + '|' + (a.caption || ''),
  divider: a => a.kind + '|' + a.caption,
  toc: a => a.of || '',
  index_block: () => '',
  bib_block: () => ''
}

const spans = row =>
  row.children.map(cell => [cell.type.name, cell.attrs.colspan, cell.attrs.rowspan].join('.')).join(' ')
export const isTall = table => table.children.some(row => row.children.some(cell => cell.attrs.rowspan > 1))
function tableKind(table) {
  if (isTall(table)) return table.children.map(spans).join('/')
  return String(table.firstChild.children.reduce((sum, cell) => sum + cell.attrs.colspan, 0))
}

/** @param {any} node @returns {string} */
function kindOf(node) {
  const { name } = node.type
  if (name === 'heading') return 'h' + node.attrs.level
  if (name === 'table') return 'table ' + tableKind(node)
  if (name === 'table_row') return 'row ' + spans(node)
  return isWhole(node) ? name + ' ' + (IDENTITY[name]?.(node.attrs) ?? JSON.stringify(plain(node.attrs))) : name
}
/** @param {(text: string) => string} normal @returns {(node: any) => Unit} */
export const unitOf = normal => node => ({
  text: normal(node.textBetween(0, node.content.size, ' ', ' ')),
  kind: kindOf(node)
})

const CLOSE = 0.2 // קטע יחיד מול קטע יחיד באותו מקום: די בדמיון קטן
const EDGES = 0.5
/** שני קטעים קצרים שההבדל ביניהם באמצע מילה @param {string} a @param {string} b */
function sameEdges(a, b) {
  const most = Math.min(a.length, b.length)
  let head = 0,
    tail = 0
  while (head < most && a[head] === b[head]) head++
  while (tail < most - head && a.at(-1 - tail) === b.at(-1 - tail)) tail++
  return head + tail >= EDGES * Math.max(a.length, b.length)
}

/** @param {Unit[]} a @param {Unit[]} b @param {boolean} [loose] קטע יחיד מול יחיד מתאימים תמיד
 * @returns {[number, number][]} */
export function pairUnits(a, b, loose = false) {
  /** @type {[number, number][]} */
  const out = []
  let i = 0,
    j = 0
  for (const [x, y] of [...matchBlocks(a, b), [a.length, b.length]]) {
    if (x - i === 1 && y - j === 1 && a[i].kind === b[j].kind) {
      const [p, q] = [a[i].text, b[j].text]
      if (loose || !p.trim() || !q.trim() || similarity(p, q) >= CLOSE || sameEdges(p, q)) out.push([i, j])
    }
    if (x < a.length) out.push([x, y])
    i = x + 1
    j = y + 1
  }
  return out
}

/** השורות המתאימות בשתי טבלאות מאותו סוג @param {any} a @param {any} b @param {(node: any) => Unit} unit
 * @returns {[number, number][]} */
export const pairRows = (a, b, unit) =>
  isTall(a) ? a.children.map((_, i) => [i, i]) : pairUnits(a.children.map(unit), b.children.map(unit))

const MOST = 12 // כמה פסקאות נבדקות כחלקים של פסקה אחת
const GAIN = 0.03

/** פסקה שנחלקה לכמה, או כמה שהתאחדו לאחת: זוג מתרחב לפסקאות שלידו שאין להן בן זוג
 * @param {Unit[]} a @param {Unit[]} b @param {[number, number][]} pairs
 * @returns {{ a0: number, a1: number, b0: number, b1: number }[]} הטווחים, כולל שני הקצוות */
export function groupPairs(a, b, pairs) {
  const groups = pairs.map(([i, j]) => ({ a0: i, a1: i, b0: j, b1: j }))
  const text = (list, from, to) =>
    list
      .slice(from, to + 1)
      .map(unit => unit.text)
      .join(' ')
  groups.forEach((group, n) => {
    if (a[group.a0].kind !== 'paragraph') return
    const before = groups[n - 1] || { a1: -1, b1: -1 },
      after = groups[n + 1] || { a0: a.length, b0: b.length }
    /** @type {['a0' | 'a1' | 'b0' | 'b1', number, Unit[], number][]} הקצה, הכיוון, הרשימה והגבול */
    const free = [
      ['a0', -1, a, before.a1],
      ['a1', 1, a, after.a0],
      ['b0', -1, b, before.b1],
      ['b1', 1, b, after.b0]
    ]
    if (!free.some(([end, step, , limit]) => group[end] + step !== limit)) return
    const score = g => similarity(text(a, g.a0, g.a1), text(b, g.b0, g.b1))
    let best = score(group)
    for (const [end, step, list, limit] of free) {
      const other = list === a ? group.b0 === group.b1 : group.a0 === group.a1 // רק אחד מהצדדים מתחלק
      for (let k = group[end] + step, left = MOST; other && k !== limit && left--; k += step) {
        if (list[k].kind !== 'paragraph' || !list[k].text.trim()) break
        const wider = score({ ...group, [end]: k })
        if (wider < best + GAIN) break
        best = wider
        group[end] = k
      }
    }
  })
  return groups
}
