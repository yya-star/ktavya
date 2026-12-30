// @ts-check
// ביטול מדויק של סימון (הדגשה, צבע, גודל…) בטווח שיש בו ביאור. הסימון חל על הביאור ועל הטקסט שבתוכו, אבל הביטול של
// ספריית העורך נקבע לפי הביאור בלבד, ולכן טקסט שכבר היה מסומן בתוכו איבד את הסימון. כאן כל שכבה חוזרת למה שהייתה.
import { ReplaceStep } from 'prosemirror-transform'
import { schema } from '../doc/schema.js'

// צעדי הסימון אינם חשופים בספריית העורך (vendor/runtime.js), אבל הם רשומים כסוגי צעדים
const Step = Object.getPrototypeOf(ReplaceStep)

const classOf = json => /** @type {any} */ (Step.fromJSON(schema, json).constructor)
const nowhere = { from: 0, to: 0, mark: { type: 'bold' } }
const AddMark = classOf({ stepType: 'addMark', ...nowhere }),
  RemoveMark = classOf({ stepType: 'removeMark', ...nowhere }),
  MarkSet = classOf({ stepType: 'markSet', steps: [] })

const hasContent = (doc, from, to) => {
  let found = false
  doc.nodesBetween(from, to, node => {
    if (node.isInline && node.content.size) found = true
    return !found
  })
  return found
}

/** @typedef {{ add: boolean, mark: import('prosemirror-model').Mark }} Change */
const applied = (marks, { add, mark }) => (add ? mark.addToSet(marks) : mark.removeFromSet(marks))

/** @param {{ from: number, to: number, mark: import('prosemirror-model').Mark }} step
 * @param {any} doc המסמך שלפני הצעד @param {boolean} add הצעד מוסיף את הסימון, או מסיר */
function restore({ from, to, mark }, doc, add) {
  /** @type {any[][]} צעד על ביאור חל גם על מה שבתוכו, ולכן מה שבתוכו מתוקן אחריו */
  const layers = []
  /** @param {any} parent @param {number} start @param {number} depth
   * @param {Change[]} changes הצעד, ומה שכבר חזר בביאורים שמסביב */
  const walk = (parent, start, depth, changes) =>
    parent.forEach((node, offset) => {
      const pos = start + offset,
        [a, b] = [Math.max(from, pos), Math.min(to, pos + node.nodeSize)]
      if (a >= b) return
      if (!node.isInline) return walk(node, pos + 1, depth, changes)
      /** @type {Change[]} */
      const back = []
      // ביאור שהטווח מתחיל בתוכו לא קיבל את הסימון בעצמו
      if (!node.content.size || pos >= from) {
        const now = changes.reduce(applied, node.marks)
        for (const m of now) if (!m.isInSet(node.marks)) back.push({ add: false, mark: m })
        for (const m of node.marks) if (!m.isInSet(now)) back.push({ add: true, mark: m })
        const steps = (layers[depth] ||= [])
        for (const change of back) {
          const Kind = change.add ? AddMark : RemoveMark,
            last = steps.at(-1)
          if (last instanceof Kind && last.to === a && last.mark.eq(change.mark))
            steps[steps.length - 1] = new Kind(last.from, b, change.mark)
          else steps.push(new Kind(a, b, change.mark))
        }
      }
      if (node.content.size) walk(node, pos + 1, depth + 1, [...changes, ...back])
    })
  walk(doc, 0, 0, [{ add, mark }])
  const steps = layers.flat()
  return steps.length === 1 ? steps[0] : new MarkSet(steps)
}

/** מחליף את חישוב הביטול של צעדי הסימון, פעם אחת, לפני שנוצר עורך */
export function exactMarkUndo() {
  for (const Kind of [AddMark, RemoveMark]) {
    const { invert } = Kind.prototype
    Kind.prototype.invert = function (doc) {
      return hasContent(doc, this.from, this.to) ? restore(this, doc, Kind === AddMark) : invert.call(this, doc)
    }
  }
  // וגם ביצוע מחדש: הצעדים שבקבוצה חלים זה אחרי זה, ולכן חוזרים מהאחרון לראשון
  MarkSet.prototype.invert = function (doc) {
    const back = []
    for (const step of this.steps) {
      const undone = step.invert(doc)
      back.unshift(...(undone instanceof MarkSet ? undone.steps : [undone]))
      doc = step.apply(doc).doc
    }
    return new MarkSet(back)
  }
}
