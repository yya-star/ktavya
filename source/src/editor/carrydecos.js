// @ts-check
// סימונים של בלוקים במסמך גדול: אחרי הקלדה הסימונים הקודמים עוברים למסמך החדש, ורק הבלוקים שהשתנו מחושבים שוב.
// בנייה של כל הסימונים מחדש בכל אות עוברת על כל המסמך, והעורך מצייר אחריה גם את מה שלא השתנה.
import { StepMap } from 'prosemirror-transform'
import { DecorationSet } from 'prosemirror-view'

/** @typedef {import('prosemirror-model').Node} PMNode */

/** מה שונה בין שני המסמכים, או null כשהם זהים @param {PMNode} old @param {PMNode} doc */
function difference(old, doc) {
  const from = old.content.findDiffStart(doc.content)
  if (from == null) return null
  let { a, b } = /** @type {{ a: number, b: number }} */ (old.content.findDiffEnd(doc.content))
  // כשאות נוספת ליד אות זהה לה, ההתחלה והסוף חופפים
  const over = Math.max(0, from - Math.min(a, b))
  a += over
  b += over
  return { from, a, b }
}

/** מיפוי של שינוי אחד, כמו Mapping של הספרייה, שאינו בין מה שהיא נותנת כאן @param {StepMap} map @returns {any} */
const mappingOf = map => ({
  maps: [map],
  map: (/** @type {number} */ pos, /** @type {number} */ side) => map.map(pos, side),
  mapResult: (/** @type {number} */ pos, /** @type {number} */ side) => map.mapResult(pos, side)
})

/** @param {DecorationSet} set הסימונים של old @param {PMNode} old @param {PMNode} doc
 * @param {(from: number, to: number) => import('prosemirror-view').Decoration[]} build הסימונים של הבלוקים העליונים שבטווח
 * @returns {DecorationSet} אותם סימונים ש־build נותן לכל המסמך */
export function carryDecos(set, old, doc, build) {
  const diff = old === doc ? null : difference(old, doc)
  if (!diff) return set
  const { from, a, b } = diff,
    moved = set.map(mappingOf(new StepMap([from, a - from, b - from])), doc),
    size = doc.content.size,
    /** גבולות הבלוקים העליונים שהשינוי נוגע בהם */
    $from = doc.resolve(from),
    $to = doc.resolve(Math.min(b, size)),
    start = $from.depth ? $from.before(1) : from - ($from.nodeBefore?.nodeSize || 0),
    end = $to.depth ? $to.after(1) : $to.pos + ($to.nodeAfter?.nodeSize || 0),
    stale = moved.find(start, end).filter(d => d.from >= start && d.to <= end)
  return (stale.length ? moved.remove(stale) : moved).add(doc, build(start, end))
}

// בכל ציור העורך שואל על כל פסקה אילו סימונים נכנסים אליה, ועובר בשביל זה על כל הסימונים: פסקאות כפול סימונים.
// גבול שבין פסקאות וסימון של פסקה שלמה לא נכנסים לפסקה, ולכן השאלה עוברת לקבוצה שאין בה הסימונים האלה
const quick = new WeakSet()
/** @param {any} set @returns {any} */
export function quickChildren(set) {
  if (!set || quick.has(set) || !set.local?.length || set.local.some(d => d.inline)) return set
  quick.add(set)
  const inside = new set.constructor([], set.children)
  set.forChild = (offset, node) => inside.forChild(offset, node)
  return set
}
