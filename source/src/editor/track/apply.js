// @ts-check
// קבלה ודחייה של שינויים, כצעדי עריכה שאפשר לבטל.
import { ReplaceStep } from 'prosemirror-transform'
import { Slice } from 'prosemirror-model'
import { changeOf, isWhole, setChange } from './marks.js'
import { joinParagraph, removeBlock } from './join.js'
import { SETTLED } from './record.js'

/** @typedef {{ from: number, to: number, kinds: ('ins' | 'del')[] }} Span */

/** מאחד טווחים צמודים, כדי שמחיקה ארוכה תהיה צעד אחד */
function push(list, from, to) {
  const last = list.at(-1)
  if (last?.[1] === from) last[1] = to
  else list.push([from, to])
}

/** מוריד סימון מהטקסט ומהביאורים, כל אחד לעצמו: ביטול של הורדה מטווח שלם היה מסמן גם את הטקסט שבתוך הביאור
 * @param {any} tr @param {number} from @param {number} to @param {any} type */
function unmark(tr, from, to, type) {
  tr.doc.nodesBetween(from, to, (node, pos) => {
    const mark = type.isInSet(node.marks)
    if (mark && node.isText) tr.removeMark(Math.max(from, pos), Math.min(to, pos + node.nodeSize), mark)
    else if (mark && pos >= from && pos + node.nodeSize <= to) tr.removeNodeMark(pos, mark)
  })
}

/** הקבלה מוחקת את מה שסומן כמחוק ומשאירה את מה שנוסף; הדחייה להפך
 * @param {any} tr @param {Span[]} spans לפי הסדר במסמך, בלי חפיפה @param {boolean} accept */
export function applyChanges(tr, spans, accept) {
  tr.setMeta(SETTLED, true).setMeta('closeHistory$', true) // כל קבלה או דחייה היא צעד ביטול משלה
  const { marks } = tr.doc.type.schema
  for (const { from, to, kinds } of [...spans].reverse()) {
    /** @type {[number, number][]} */
    const cuts = []
    const whole = [],
      ends = [],
      kept = []
    tr.doc.nodesBetween(from, to, (node, pos) => {
      const end = pos + node.nodeSize
      if (node.isInline) {
        // ביאור שהטווח הוא קטע מתוכו: לא הביאור עצמו נבחר
        const inside = !node.isText && !node.isLeaf && (pos < from || end > to)
        const drops = !inside && kinds.some(kind => (kind === 'del') === accept && changeOf(node, kind))
        if (drops) push(cuts, Math.max(from, pos), Math.min(to, end))
        return !drops
      }
      const at = isWhole(node) ? pos : end - 1
      if (!node.attrs.tc || at < from || at >= to) return true
      const drop = kinds.find(kind => (kind === 'del') === accept && node.attrs.tc[kind])
      if (!drop) kept.push(pos)
      else if (isWhole(node)) whole.push(pos)
      else ends.push(pos)
      return !(drop && isWhole(node))
    })
    for (const kind of kinds) if ((kind === 'ins') === accept) unmark(tr, from, to, marks[kind])
    for (const pos of kept) {
      let { tc } = tr.doc.nodeAt(pos).attrs
      for (const kind of kinds) tc = setChange(tc, kind, null)
      tr.setNodeAttribute(pos, 'tc', tc)
    }
    // מה שיורד: מהסוף להתחלה, ואחרי הטקסט – הבלוקים וסופי הפסקאות
    const start = tr.steps.length
    for (const [a, b] of cuts.reverse()) tr.step(new ReplaceStep(a, b, Slice.empty))
    const moved = pos => tr.mapping.slice(start).map(pos)
    for (const [pos, block] of [...whole.map(p => [p, true]), ...ends.map(p => [p, false])].sort(
      (a, b) => b[0] - a[0]
    )) {
      const at = moved(pos)
      if (!block) joinParagraph(tr, at)
      else if (!removeBlock(tr, at)) tr.setNodeAttribute(at, 'tc', null)
    }
  }
  return tr
}

/** כל השינויים במסמך @param {any} tr @param {boolean} accept */
export const applyAll = (tr, accept) =>
  applyChanges(tr, [{ from: 0, to: tr.doc.content.size, kinds: ['ins', 'del'] }], accept)
