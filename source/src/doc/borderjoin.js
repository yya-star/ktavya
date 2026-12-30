// @ts-check
// פסקאות רצופות עם אותם גבולות הן מסגרת אחת, כמו ב־Word: הקו העליון רק בראשונה, התחתון רק באחרונה,
// וביניהן הקו "בין פסקאות" אם נקבע. הרווח שבין הפסקאות נכנס לתוך המסגרת, כדי שקווי הצד לא ייקטעו.
// חל על גבולות מהסוג החדש (edges) ועל גבולות שבאו מסגנון של Word; גבולות בערך הישן נשארים מסגרת לכל פסקה.
import { styleFor } from './paraframe.js'
import { betweenCss, edgesOf, formatEdges } from './paraborders.js'
import { ctxSpaceMap } from './ctxspace.js'

/** @typedef {import('prosemirror-model').Node} Node */
/** @typedef {{ above: string, below: string }} Join above – התוספת לעיצוב כשהקודמת באותה מסגרת, below – כשהבאה בה */

/** יש בחיבור גבולות שיכולים להצטרף? @param {Node} doc @param {any} meta */
function joinable(doc, meta) {
  if (Object.values(meta.styles?.para || {}).some(st => (st.word && st.border) || st.edges)) return true
  let found = false
  doc.descendants(n => {
    if (n.attrs.edges && n.attrs.edges !== 'none') found = true
    return !found && !n.isTextblock
  })
  return found
}

/** @param {Node} doc @param {any} meta @returns {Map<Node, Join>} */
export function borderJoins(doc, meta) {
  const out = new Map()
  if (!joinable(doc, meta)) return out
  const close = ctxSpaceMap(doc, meta)
  // מה שקובע אם שתי פסקאות באותה מסגרת: אותם גבולות ואותן הזחות
  const shapeOf = node => {
    if (!node.isTextblock) return null
    const { attrs } = node,
      st = styleFor(node, meta)
    if (!attrs.edges && (attrs.border || !(st?.word || st?.edges))) return null
    const edges = edgesOf(attrs, st),
      text = formatEdges(edges)
    if (!text) return null
    const size = attrs.size || st?.size || 12,
      points = k => Math.round((attrs[k] ?? st?.[k] ?? 0) * size)
    return {
      edges,
      key: [text, points('indent'), points('indentEnd'), attrs.wnum || '', attrs.dir || ''].join('/'),
      st
    }
  }
  const gap = (node, st, key, side) =>
    close.get(node.attrs.id)?.[side] ? 0 : Number(node.attrs[key] ?? st?.[key] ?? 0) || 0
  const put = (node, key, css) => out.set(node, { above: '', below: '', ...out.get(node), [key]: css })
  const scan = parent => {
    let before = null,
      was = null
    parent.forEach(node => {
      const now = shapeOf(node)
      if (now && was?.key === now.key) {
        const space = Math.max(gap(before, was.st, 'spaceAfter', 'bottom'), gap(node, now.st, 'spaceBefore', 'top'))
        put(before, 'below', `border-bottom:none;margin-bottom:0;padding-bottom:${space}pt`)
        put(node, 'above', ['margin-top:0', ...betweenCss(now.edges)].join(';'))
      }
      before = node
      was = now
      if (!node.isTextblock && !node.isAtom) scan(node)
    })
  }
  scan(doc)
  return out
}

/** מוסיף לאלמנט של פסקה את החיבור לשכנותיה. בפסקה שנחתכה בין עמודים – רק בקצה שנשאר שלה
 * @param {Element} el @param {Join | undefined} join @param {{ start?: boolean, end?: boolean }} [part] */
export function applyJoin(el, join, { start = true, end = true } = {}) {
  if (!join || !(el instanceof HTMLElement)) return
  el.style.cssText += ';' + [start && join.above, end && join.below].filter(Boolean).join(';')
}
