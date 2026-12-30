// @ts-check
// החיבור כעץ של כותרות: מה שייך לכל כותרת (עד הכותרת הבאה באותה רמה או גבוהה ממנה), ולאן פרק יכול לזוז.
// רק כותרות ברמה העליונה של החיבור, כמו בתוכן העניינים
import { tocLevel } from './outlinelevel.js'

export const MAX_LEVEL = 4

/** to – סוף התוכן של הכותרת, כולל הכותרות שמתחתיה; kids – יש כותרות מתחתיה
 * @typedef {{ node: import('prosemirror-model').Node, pos: number, to: number, level: number, id: string, kids: boolean }} Heading */

/** @param {import('prosemirror-model').Node} doc @returns {Heading[]} */
export function headingTree(doc) {
  /** @type {Heading[]} */
  const out = []
  /** @type {Heading[]} */
  let open = []
  doc.forEach((node, pos) => {
    const level = tocLevel(node)
    if (!level) return
    for (const h of open) if (h.level >= level) h.to = pos
    open = open.filter(h => h.level < level)
    const parent = open.at(-1)
    if (parent) parent.kids = true
    const h = { node, pos, to: doc.content.size, level, id: node.attrs.id, kids: false }
    out.push(h)
    open.push(h)
  })
  return out
}

/** הכותרת שהמיקום נמצא בתוכן שלה @param {Heading[]} tree @param {number} pos */
export const headingAt = (tree, pos) => tree.filter(h => h.pos <= pos).at(-1) || null

/** לאן הפרק עובר בצעד אחד למעלה (‎-1) או למטה (1); null – אין לאן
 * @param {Heading[]} tree @param {Heading} h @param {-1 | 1} dir */
export function stepTarget(tree, h, dir) {
  const at = tree.indexOf(h)
  if (dir < 0)
    return (
      tree
        .slice(0, at)
        .filter(x => x.level <= h.level)
        .at(-1)?.pos ?? null
    )
  const next = tree.slice(at + 1).find(x => x.pos >= h.to)
  if (!next) return null
  // אחרי פרק באותה רמה – אחרי כל התוכן שלו; אחרי כותרת גבוהה יותר – בתחילת התוכן שלה, לפני הכותרת הראשונה שבה
  if (next.level === h.level) return next.to
  return tree[tree.indexOf(next) + 1]?.pos ?? next.to
}
