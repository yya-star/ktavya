// @ts-check
// מספרי שורות בדפי הכתיבה. השורות נקראות מהעורך עצמו אחרי העימוד; פסקה שלא השתנתה ואין בה גבול עמוד לא נמדדת שוב
import { docState } from '../../../ctx/doc.js'
import { decorOf } from '../../../doc/pagedecor.js'
import { LineCount, UNNUMBERED, columnsAt, columnsOf, sectionsOf, textLines } from '../../../layout/decor/linecount.js'
import { mirrorShift } from './mirror.js'

/** @typedef {import('../../../layout/decor/labels.js').Label} Label */

/** השורות של פסקה ביחס לראש שלה, בלי הזום @type {WeakMap<import('prosemirror-model').Node, { top: number, bottom: number }[]>} */
let known = new WeakMap()
/** אחרי שינוי בגופנים, בסגנונות או במידות הדף */
export const forgetLines = () => (known = new WeakMap())

/** מספרי השורות של כל עמוד, במידות של הגיליון שלו; null – בלי מספור
 * @param {any} pw PageWrite @param {any} g pw.geom() @param {number} ratio @returns {Label[][] | null} */
export function lineLabels(pw, g, ratio) {
  const conf = decorOf(docState.meta).lines
  if (!conf || !pw.pages.length) return null
  const { view } = docState,
    { doc } = view.state,
    count = new LineCount(conf, sectionsOf(doc)),
    // הגיליונות עומדים בתוך המסגרת של הדף
    origin = pw.paper.getBoundingClientRect().left + pw.paper.clientLeft * ratio,
    cols = columnsOf(view.dom, ratio),
    whole = columnsAt(cols.edge(0), 1, 0, 1),
    // עמוד k מתחיל ב־tops[k]
    tops = pw.pages.map((_, k) => pw.pageTop(k) ?? Infinity),
    /** @type {Label[][]} */
    out = tops.map(() => [])
  let page = -1
  const enter = y => {
    while (page + 1 < tops.length && tops[page + 1] <= y) {
      page++
      count.page()
    }
    return Math.max(0, page)
  }
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return !['table', 'title_page'].includes(node.type.name)
    const el = view.nodeDOM(pos)
    if (!(el instanceof HTMLElement) || node.attrs.noLineNum || el.closest(UNNUMBERED)) return false
    const own = el.closest('.pw-own'),
      at = own ? columnsOf(own, ratio) : el.closest('.pw-span') ? whole : cols
    for (const line of read(el, node, at, ratio)) {
      const k = enter((line.top + line.bottom) / 2),
        [n] = count.take(node.attrs.id, 1)
      if (!n) continue
      // בשוליים מראה הגיליון של עמוד זוגי מוזז, והטקסט נשאר במקומו
      const shift = mirrorShift(docState.meta, k),
        left = origin / ratio - shift
      out[k].push({
        n,
        top: (line.top - tops[k]) / ratio,
        height: (line.bottom - line.top) / ratio,
        edge: at.edge(line.col) / ratio - left,
        room: line.col ? at.gap / ratio : shift ? g.out : g.inn,
        inner: line.col > 0
      })
    }
    return false
  })
  return out
}

/** @param {HTMLElement} el @param {import('prosemirror-model').Node} node @param {ReturnType<typeof columnsAt>} cols
 * @param {number} ratio */
function read(el, node, cols, ratio) {
  // בטורים או כשגבול עמוד עובר בפסקה, המקום של כל שורה תלוי במה שסביבה
  if (cols.gap || el.querySelector('.pw-w')) return textLines(el, cols.of)
  const { top } = el.getBoundingClientRect()
  let lines = known.get(node)
  if (!lines) {
    lines = textLines(el).map(l => ({ top: (l.top - top) / ratio, bottom: (l.bottom - top) / ratio }))
    known.set(node, lines)
  }
  return lines.map(l => ({ top: top + l.top * ratio, bottom: top + l.bottom * ratio, col: 0 }))
}
