// @ts-check
// הקלדה בהרכבה: מקלדת של טלפון (גם תיקון של מילה שלמה) ושיטות קלט. באמצע ההרכבה הדפדפן מחזיק את הטקסט שבעורך, וסימון או
// החזרה של מה שנמחק היו משבשים אותו. לכן בזמן ההרכבה העריכה חלה כמו שהיא, ובסופה כל מה שהשתנה מאז תחילתה נרשם בבת אחת,
// כחלק מאותו צעד ביטול.
import { Plugin } from 'prosemirror-state'
import { ReplaceStep } from 'prosemirror-transform'
import { docState } from '../../ctx/doc.js'

const COMPOSED = 'trackComposed'
const SETTLE = 60 // אלפיות שנייה עד שהעורך קורא מהדפדפן את האות האחרונה

/** @type {{ view: any, start: any, meta: any, id: string } | null} */
let open = null
let count = 0,
  timer = 0

/** הקטע השונה בין שני מסמכים: from – ההתחלה בשניהם, a ו־b – הסוף בכל אחד; null – אין הבדל @param {any} doc @param {any} target */
function difference(doc, target) {
  const from = doc.content.findDiffStart(target.content)
  if (from == null) return null
  const { a, b } = doc.content.findDiffEnd(target.content)
  const overlap = Math.max(0, from - Math.min(a, b))
  return { from, a: a + overlap, b: b + overlap }
}
const put = (tr, target, { from, a, b }) => tr.step(new ReplaceStep(from, a, target.slice(from, b)))

/** ההרכבה כולה כעריכה אחת של המסמך שהיה בתחילתה @param {any} start @param {any} target @returns {any} */
function wholeEdit(start, target) {
  const { doc, selection } = start,
    diff = difference(doc, target)
  if (!diff) return null
  // מה שנכתב במקום הסמן או במקום הבחירה, גם כשאותה אות נמצאת לידו
  const { from, to } = selection,
    end = to + target.content.size - doc.content.size
  if (end >= from) {
    const typed = start.tr
    if (!typed.maybeStep(new ReplaceStep(from, to, target.slice(from, end))).failed && typed.doc.eq(target))
      return typed
  }
  // מילה שהוחלפה באחרת: הרישום מוצא בפסקה את המילים השלמות
  const $a = doc.resolve(diff.a),
    $from = doc.resolve(diff.from)
  if (diff.from < diff.a && diff.from < diff.b && $a.parent.inlineContent && $from.parent.inlineContent) {
    const rest = $a.end() - diff.a
    return put(start.tr, target, { from: $from.start(), a: diff.a + rest, b: diff.b + rest })
  }
  return put(start.tr, target, diff)
}
const selectionIn = (doc, selection) => selection.constructor.fromJSON(doc, selection.toJSON())

/** העסקה באה בזמן הרכבה, והרישום שלה יבוא בסופה @param {any} state @param {any} tr */
export function isComposing(state, tr) {
  if (open?.view.state !== state || open.meta !== docState.meta) return false
  tr.setMeta('composition', open.id) // כל ההרכבה והרישום שלה הם צעד ביטול אחד
  return true
}

/** בעסקה שסוגרת הרכבה: רושם את כל מה שהשתנה מתחילתה @param {any} tr @param {(state: any, tr: any) => any} write
 * @returns {any} העסקה, או null כשזו עסקה אחרת */
export function closeComposition(tr, write) {
  const start = tr.getMeta(COMPOSED)
  if (!start) return null
  const whole = wholeEdit(start, tr.doc)
  if (!whole) return tr
  const made = write(start, whole.setSelection(selectionIn(whole.doc, tr.selection)))
  const change = difference(tr.doc, made.doc)
  if (change) put(tr, made.doc, change).setSelection(selectionIn(tr.doc, made.selection))
  return made.storedMarks ? tr.setStoredMarks(made.storedMarks) : tr
}

function finish() {
  if (!open || open.view.composing) return // הרכבה חדשה התחילה מיד אחרי הקודמת: שתיהן יירשמו יחד
  const { view, start, meta, id } = open
  open = null
  if (view.isDestroyed || meta !== docState.meta || view.state.doc === start.doc) return
  view.dispatch(view.state.tr.setMeta(COMPOSED, start).setMeta('composition', id))
}

export const trackComposePlugin = new Plugin({
  props: {
    handleDOMEvents: {
      compositionstart(view) {
        clearTimeout(timer)
        if (open?.view !== view) {
          finish()
          open = { view, start: view.state, meta: docState.meta, id: 'track' + ++count }
        }
        return false
      },
      compositionend() {
        clearTimeout(timer)
        timer = setTimeout(finish, SETTLE)
        return false
      }
    }
  }
})
