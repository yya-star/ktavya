// @ts-check
// רישום השינויים. כל עריכה – הקלדה, מחיקה, הדבקה, גרירה, החלפה, פקודה – עוברת כאן לפני שהיא חלה על המסמך (dispatch של
// הגוף ושל כל עורך ביאור). העריכה עצמה לא משתנה; נוספים לה צעדים: מה שנמחק חוזר כשהוא מסומן, ומה שנוסף מסומן.
// הכול באותה עסקה, ולכן ביטול אחד מחזיר את הכול.
import { Slice } from 'prosemirror-model'
import { ReplaceStep } from 'prosemirror-transform'
import { TextSelection } from 'prosemirror-state'
import { isHistoryTransaction } from 'prosemirror-history'
import { inlineChange, isWhole } from './marks.js'
import { contentChanges } from './diff.js'
import { deletedSlice, freshIds } from './deleted.js'
import { hasChanges } from './resolve.js'

/** סימון לעסקה שאין לרשום: קבלה ודחייה של שינויים, ועדכון שכבר נרשם בעורך של ביאור */
export const SETTLED = 'trackSettled'

const paragraphAt = $pos => ($pos.parent.isTextblock ? $pos.parent : null)

/** @param {any} tr @param {number} pos מקום בתוך פסקה @param {any} tc @param {any} [like] הפסקה שהסוג והעיצוב שלה חוזרים */
function setEnd(tr, pos, tc, like) {
  const $pos = tr.doc.resolve(pos),
    node = paragraphAt($pos)
  if (!node) return
  // כותרת שההמשך שלה נכנס לפריט ברשימה או לתא: אין שם כותרות
  const depth = $pos.depth - 1,
    index = $pos.index(depth)
  if (like && !$pos.node(depth).canReplaceWith(index, index + 1, like.type)) like = null
  if (like && !node.hasMarkup(like.type, { ...like.attrs, tc: node.attrs.tc }))
    tr.setNodeMarkup($pos.before(), like.type, { ...like.attrs, tc })
  else if (JSON.stringify(node.attrs.tc) !== JSON.stringify(tc)) tr.setNodeAttribute($pos.before(), 'tc', tc)
}

/** מה שבין from ל־to הוא הוספה. typed – המשתמש כתב כאן, גם אם הסמן היה בתוך טקסט מחוק
 * @param {any} tr @param {number} from @param {number} to @param {any} stamp @param {boolean} typed */
function markInserted(tr, from, to, stamp, typed) {
  const { ins, del } = tr.doc.type.schema.marks,
    mark = ins.create(stamp)
  /** @type {number[]} */
  const blocks = []
  /** @type {[number, number][]} */
  const gone = []
  let fresh = false
  tr.doc.nodesBetween(from, to, (node, pos) => {
    const end = pos + node.nodeSize
    if (node.isInline) {
      if (pos < from && !node.isText) return true // קטע בתוך ביאור
      const range = /** @type {[number, number]} */ ([Math.max(from, pos), Math.min(to, end)])
      // טקסט שכבר היה מחוק ובא עם מה שהוזז – המחיקה כבר רשומה במקומו הקודם
      if (del.isInSet(node.marks) && !typed) gone.push(range)
      if (ins.isInSet(node.marks)?.attrs.author !== stamp.author) fresh = true
      return false
    }
    if (isWhole(node)) {
      if (pos < from || end > to) return true
      blocks.push(pos)
      return false
    }
    if (node.isTextblock && end > from && end <= to) blocks.push(pos)
    return true
  })
  // קודם המאפיינים והסימנים, שלא מזיזים מקומות
  for (const pos of blocks) tr.setNodeAttribute(pos, 'tc', { ins: stamp })
  if (typed) tr.removeMark(from, to, del)
  if (fresh) tr.addMark(from, to, mark)
  for (const [a, b] of gone.reverse()) tr.delete(a, b)
}

const idsIn = (doc, ranges) => {
  /** @type {Set<string>} */
  const ids = new Set()
  for (const { fromB, toB } of ranges)
    if (toB > fromB) doc.nodesBetween(fromB, toB, node => void (node.attrs.id && ids.add(node.attrs.id)))
  return ids
}

/** טווח אחד: המחוק חוזר לפני מה שבא במקומו
 * @param {any} tr @param {import('./diff.js').Range} range @param {any} stamp @param {boolean} typed
 * @param {Set<string>} taken המזהים של כל מה שנוסף בעסקה
 * @returns {{ size: number, end: number } | null} המקום שתפס המחוק, והמקום שאחרי מה שנוסף; null – אי אפשר לרשום */
function recordRange(tr, { fromA, toA, fromB, toB }, stamp, typed, taken) {
  const old = tr.docs[0]
  let slice = Slice.empty
  if (toA > fromA) {
    const marked = deletedSlice(old.slice(fromA, toA), stamp)
    if (!marked) return null
    slice = freshIds(marked, taken)
  }
  if (slice.size && tr.maybeStep(new ReplaceStep(fromB, fromB, slice)).failed) return null
  const { size } = slice,
    steps = tr.steps.length
  if (toB > fromB) markInserted(tr, fromB + size, toB + size, stamp, typed)
  // הפסקה שהמחיקה מתחילה בה: הסוף שלה, אם נמחק, רשום בקטע שחזר
  let first = size ? slice.content.firstChild : null
  for (let depth = slice.openStart; depth > 1 && first; depth--) first = first.firstChild
  if (first?.isTextblock && slice.openStart && slice.content.childCount > 1)
    setEnd(tr, fromB, first.attrs.tc, paragraphAt(old.resolve(fromA)))
  return { size, end: tr.mapping.slice(steps).map(toB + size) }
}

/** עד סוף הפסקה ועד בכלל: מה שנמחק לא תמיד יכול לחזור לפני בלוק שבא במקומו, כשהסוף של הפסקה נשאר מחוץ לטווח
 * @param {any} tr @param {import('./diff.js').Range} range */
function wholeEnd(tr, range) {
  const { toA, toB } = range,
    ends = [tr.docs[0].resolve(toA), tr.doc.resolve(toB)].every(
      p => paragraphAt(p) && p.parentOffset === p.parent.content.size
    )
  return ends ? { ...range, toA: toA + 1, toB: toB + 1 } : range
}

/** סוף הפסקה שאחרי השינוי נשאר מה שהיה: חלוקה וצירוף מעתיקים מאפיינים מהפסקה הלא נכונה. הסוג והעיצוב שייכים לסוף
 * הפסקה, כמו ב־Word: פסקאות שנוספו לפני המשך של פסקה, או שהתחברו אליה, לא משנות אותם
 * @param {any} tr @param {{ fromA: number, toA: number }} range @param {number} start @param {number} pos סוף מה שנוסף */
function keepEnd(tr, { fromA, toA }, start, pos) {
  const old = tr.docs[0],
    $end = old.resolve(toA),
    node = paragraphAt($end),
    now = paragraphAt(tr.doc.resolve(pos))
  if (!node || !now) return
  const $start = old.resolve(fromA),
    first = paragraphAt($start)
  const split = tr.doc.resolve(start).end() < pos && $end.parentOffset < node.content.size,
    // הפסקה הראשונה כולה נוספה במעקב, וגם הסוף שלה, שנמחק עכשיו
    added =
      first && toA > $start.end() && first.attrs.tc?.ins && first.children.every(child => inlineChange(child, 'ins'))
  setEnd(tr, pos, node.attrs.tc, split || added ? node.type.create({ ...node.attrs, id: now.attrs.id }) : null)
}

/** @param {any} tr @returns {boolean} */
const skip = tr =>
  !tr.docChanged || isHistoryTransaction(tr) || tr.getMeta(SETTLED) || tr.getMeta('addToHistory') === false

/** בחיבור שיש בו שינויים ולא רושמים בו: טקסט חדש לא נבלע בתוך הוספה או מחיקה שלידו, וסוף פסקה לא מוכפל
 * @param {any} tr */
export function settle(tr) {
  if (skip(tr) || !hasChanges(tr.docs[0])) return tr
  const { ins, del } = tr.doc.type.schema.marks,
    stored = tr.storedMarks,
    { selection } = tr
  const { ranges, cells } = contentChanges(tr)
  if (cells) return tr
  const steps = tr.steps.length
  for (const { fromA, toA, fromB, toB } of ranges.reverse()) {
    const $from = tr.doc.resolve(fromB),
      inline = $from.parent.inlineContent,
      split = inline && toB > $from.end()
    if (inline && !split && fromA === toA) tr.removeMark(fromB, toB, ins).removeMark(fromB, toB, del)
    // הקלדה במקום טקסט מחוק שסומן
    else if (inline && !split && selection.empty && selection.head === toB) tr.removeMark(fromB, toB, del)
    if (split) setEnd(tr, fromB, null)
    keepEnd(tr, { fromA, toA }, toB, toB)
  }
  if (tr.steps.length > steps && stored) tr.setStoredMarks(stored)
  return tr
}

/** @param {any} state המצב לפני העריכה @param {any} tr @param {{ author: string, date: string }} stamp
 * @returns {{ tr: any, missed: boolean }} missed – יש בעריכה חלק שאי אפשר לרשום, והוא חל בלי רישום */
export function record(state, tr, stamp) {
  if (skip(tr)) return { tr, missed: false }
  const { ranges, cells } = contentChanges(tr)
  if (cells) return { tr, missed: true }
  if (!ranges.length) return { tr, missed: false }
  const stored = tr.storedMarks,
    scrolled = tr.scrolledIntoView,
    alone = tr.steps.length === 1,
    { selection } = tr,
    last = ranges.at(-1),
    taken = idsIn(tr.doc, ranges),
    typed = selection.empty && selection.head === last.toB && last.toB > last.fromB,
    erased = ranges.length === 1 && selection.empty && last.toB === last.fromB ? last : null
  let missed = false
  for (const range of [...ranges].reverse()) {
    const own = typed && range === last,
      done = recordRange(tr, range, stamp, own, taken) || recordRange(tr, wholeEnd(tr, range), stamp, own, taken)
    if (!done) {
      missed = true
      continue
    }
    const { size, end } = done
    keepEnd(tr, range, range.fromB + size, end)
    // Delete ומחיקת בחירה: הסמן אחרי המחוק; Backspace: לפניו
    if (range === erased && size) {
      const forward = !state.selection.empty || state.selection.head <= range.fromA
      const at = tr.doc.resolve(range.fromB + (forward ? size : 0))
      tr.setSelection(TextSelection.near(at, forward ? 1 : -1))
    }
  }
  if (stored) tr.setStoredMarks(stored)
  if (!alone || !tr.doc.eq(state.doc)) return { tr, missed }
  // מחיקה של מה שכבר מחוק: רק הסמן זז, ואין מה לבטל
  const moved = state.tr.setSelection(tr.selection.constructor.fromJSON(state.doc, tr.selection.toJSON()))
  return { tr: scrolled ? moved.scrollIntoView() : moved, missed }
}
