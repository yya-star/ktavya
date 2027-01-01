// @ts-check
// השורות בגוף כפי שהן מצוירות בעורך: כמה שורות בטווח, איפה הסמן, ותחילת שורה לפי מספר
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { UNNUMBERED, textLines } from '../../layout/decor/linecount.js'

/** @typedef {import('prosemirror-view').EditorView} EditorView */

const LIMIT = 3000000 // בחיבור גדול יותר קריאת השורות מהמסך נמשכת שניות
export const linesKnown = () =>
  docState.view.state.doc.content.size <= LIMIT && !!docState.view.dom.getClientRects().length

const middle = (view, pos) => {
  const c = view.coordsAtPos(pos)
  return (c.top + c.bottom) / 2
}
/** התו הראשון בשורה שהקצה העליון שלה top, בטווח שבתוך פסקה אחת @param {EditorView} view */
function lineStart(view, from, to, top) {
  while (from < to) {
    const mid = (from + to) >> 1
    if (middle(view, mid) >= top - 1) to = mid
    else from = mid + 1
  }
  return from
}

/** השורה בפסקה והתו בשורה שהסמן בהם @param {EditorView} view */
export function caretLine(view) {
  const { $head } = view.state.selection,
    at = $head.parent.isTextblock && view.domAtPos($head.start()).node,
    block = at instanceof HTMLElement ? at.closest('p,h1,h2,h3,h4,h5,h6') || at : null
  if (!block) return null
  const here = middle(view, $head.pos),
    lines = textLines(block),
    line = Math.max(
      0,
      lines.findIndex(l => here >= l.top - 1 && here <= l.bottom + 1)
    )
  return { line: line + 1, column: $head.pos - lineStart(view, $head.start(), $head.pos, lines[line]?.top ?? here) + 1 }
}

/** קורא לפי הסדר את הפסקאות שנספרות: בלי פסקאות ריקות, טבלאות, תוכן עניינים ומפתח
 * @param {number} from @param {number} to
 * @param {(node: import('prosemirror-model').Node, pos: number, lines: ReturnType<typeof textLines>) => boolean} read
 *   false עוצר */
function eachBlock(from, to, read) {
  const view = docState.view
  let on = true
  services.pageWrite?.near.release()
  view.state.doc.nodesBetween(from, to, (node, pos) => {
    if (!on) return false
    if (!node.isTextblock) return true
    const dom = node.content.size ? view.nodeDOM(pos) : null
    if (dom instanceof HTMLElement && !dom.closest(UNNUMBERED)) on = read(node, pos, textLines(dom))
    return false
  })
}

/** כמה שורות יש בטווח; שורה שהטווח נוגע רק בחלק ממנה נספרת. side – סוף טווח בתחילת שורה: ‎-1 בלי השורה הזאת, 1 איתה
 * @param {number} from @param {number} to @param {-1 | 1} [side] */
export function countLines(from, to, side = -1) {
  const view = docState.view
  let sum = 0
  eachBlock(from, to, (node, pos, lines) => {
    const start = pos + 1,
      end = pos + node.nodeSize - 1
    if (start < from || end > to) {
      const top = view.coordsAtPos(Math.max(from, start)).top,
        bottom = view.coordsAtPos(Math.min(to, end), side).bottom
      sum += lines.filter(l => l.bottom > top + 1 && l.top < bottom - 1).length
    } else sum += lines.length
    return true
  })
  return sum
}

/** תחילת השורה במספר n (מ־1); אחרי השורה האחרונה – השורה האחרונה @param {number} n */
export function linePos(n) {
  const view = docState.view
  let left = Math.max(1, n),
    found = 1
  eachBlock(0, view.state.doc.content.size, (node, pos, lines) => {
    if (!lines.length) return true // פסקה שהתצוגה הסתירה, למשל מחיקה במעקב שלא מוצגת
    const line = lines[Math.min(left, lines.length) - 1]
    found = lineStart(view, pos + 1, pos + node.nodeSize - 1, line.top)
    left -= lines.length
    return left > 0
  })
  return found
}
