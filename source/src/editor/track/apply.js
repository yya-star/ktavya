// @ts-check
// קבלה ודחייה של שינויים, כצעדי עריכה שאפשר לבטל.
import { ReplaceStep } from 'prosemirror-transform'
import { Slice } from 'prosemirror-model'
import { changeOf, isWhole, setChange } from './marks.js'
import { joinParagraph, removeBlock } from './join.js'
import { SETTLED } from './record.js'

/** author – רק השינויים של המחבר הזה
 * @typedef {{ from: number, to: number, kinds: ('ins' | 'del')[], author?: string }} Span */

/** @param {any} node @param {'ins' | 'del'} kind @param {string} [author] */
function hasChange(node, kind, author) {
  const stamp = changeOf(node, kind)
  return !!stamp && (author == null || stamp.author === author)
}

/** מאחד טווחים צמודים, כדי שמחיקה ארוכה תהיה צעד אחד */
function push(list, from, to) {
  const last = list.at(-1)
  if (last?.[1] === from) last[1] = to
  else list.push([from, to])
}

/** מוריד סימון מהטקסט ומהביאורים, כל אחד לעצמו: ביטול של הורדה מטווח שלם היה מסמן גם את הטקסט שבתוך הביאור
 * @param {any} tr @param {Span} span @param {any} type */
function unmark(tr, { from, to, author }, type) {
  tr.doc.nodesBetween(from, to, (node, pos) => {
    const mark = hasChange(node, type.name, author) && type.isInSet(node.marks)
    if (mark && node.isText) tr.removeMark(Math.max(from, pos), Math.min(to, pos + node.nodeSize), mark)
    else if (mark && pos >= from && pos + node.nodeSize <= to) tr.removeNodeMark(pos, mark)
  })
}

/** הקבלה מוחקת את מה שסומן כמחוק ומשאירה את מה שנוסף; הדחייה להפך
 * @param {any} tr @param {Span[]} spans לפי הסדר במסמך, בלי חפיפה @param {boolean} accept */
export function applyChanges(tr, spans, accept) {
  tr.setMeta(SETTLED, true).setMeta('closeHistory$', true) // כל קבלה או דחייה היא צעד ביטול משלה
  const { marks } = tr.doc.type.schema
  for (const span of [...spans].reverse()) {
    const { from, to, kinds, author } = span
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
        const drops = !inside && kinds.some(kind => (kind === 'del') === accept && hasChange(node, kind, author))
        if (drops) push(cuts, Math.max(from, pos), Math.min(to, end))
        return !drops
      }
      const at = isWhole(node) ? pos : end - 1
      if (!node.attrs.tc || at < from || at >= to) return true
      const drop = kinds.find(kind => (kind === 'del') === accept && hasChange(node, kind, author))
      if (!drop) kept.push(pos)
      else if (isWhole(node)) whole.push(pos)
      else ends.push(pos)
      return !(drop && isWhole(node))
    })
    for (const kind of kinds) if ((kind === 'ins') === accept) unmark(tr, span, marks[kind])
    for (const pos of kept) {
      const node = tr.doc.nodeAt(pos)
      let { tc } = node.attrs
      for (const kind of kinds) if (hasChange(node, kind, author)) tc = setChange(tc, kind, null)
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

/** כל השינויים במסמך, או כל אלה של מחבר אחד @param {any} tr @param {boolean} accept @param {string} [author] */
export const applyAll = (tr, accept, author) =>
  applyChanges(tr, [{ from: 0, to: tr.doc.content.size, kinds: ['ins', 'del'], author }], accept)
