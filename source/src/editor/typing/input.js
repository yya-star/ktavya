// @ts-check
// תיקון ועיצוב בזמן ההקלדה – הביצוע. נקרא מכל העורכים: תו שהוקלד (triggerInput ב־editor/paste.js) ו־Enter (commands/keys.js).
// קודם נכנס מה שהוקלד, ואחריו ההחלפה כצעד ביטול משלה: Ctrl+Z מיד אחריה מחזיר את הטקסט כמו שהוקלד.
import { TextSelection } from 'prosemirror-state'
import { schema } from '../../doc/schema.js'
import { docState } from '../../ctx/doc.js'
import { newId } from '../../util.js'
import { MAX_KEY } from './prefs.js'
import { correctionFor } from './correct.js'
import { addressIn, formatFor, ruleOf } from './format.js'
import { overtypeInput } from './overtype.js'

const LOOK_BACK = MAX_KEY + 80
// סימונים שהחלפה של חלק מהם הייתה מוחקת או מקצרת: מתקנים רק כשהם על כל הקטע
const TIED = ['anchor', 'comment', 'link']

// הטקסט שלפני הסמן. ביאור נספר כסימן אחד: התוכן שלו אינו המשך של הפסקה, ותיקון שחוצה את הגבול שלו היה נכנס לתוכו
function textBefore($from) {
  let text = ''
  $from.parent.forEach((child, at) => {
    const left = $from.parentOffset - at
    if (left > 0) text += child.isText ? child.text.slice(0, left) : '\ufffc'
  })
  return text.slice(-LOOK_BACK)
}

// היסטוריית הביטול היא של החיבור, גם כשמקלידים בביאור
const closeStep = () => docState.view.dispatch(docState.view.state.tr.setMeta('closeHistory$', true))
function ownStep(view, tr) {
  closeStep()
  view.dispatch(tr)
  closeStep()
}

const tiedMarks = marks => marks.filter(m => TIED.includes(m.type.name))
function replaceBefore(view, { size, text }, end) {
  const { doc, tr } = view.state,
    from = end - size,
    parts = []
  doc.nodesBetween(from, end, node => {
    if (node.isText) parts.push(tiedMarks(node.marks))
  })
  if (parts.some(marks => marks.length !== parts[0].length || !marks.every((m, i) => m.eq(parts[0][i])))) return
  // המעבר לשורה בתוך קטע שהוחלף הוא רווח: ההחלפה נשארת בתוך הפסקה
  ownStep(view, tr.replaceWith(from, end, schema.text(text.replace(/\s*\n\s*/g, ' '), doc.nodeAt(from).marks)))
}

function linkBefore(view, before, end) {
  const found = addressIn(before)
  if (!found) return false
  const to = end - found.back,
    from = to - found.size,
    { doc, tr } = view.state
  if (doc.rangeHasMark(from, to, schema.marks.link)) return false
  ownStep(view, tr.addMark(from, to, schema.marks.link.create({ href: found.href })))
  return true
}

/** תו שהוקלד בעורך. true – התו כבר נכנס, עם מה שהתחלף בעקבותיו @param {any} view @param {string} typed */
export function typedInput(view, typed) {
  const { selection } = view.state
  if (typed.length !== 1 || !(selection instanceof TextSelection) || !selection.empty) return false
  const before = textBefore(selection.$from),
    change = correctionFor(before, typed) || formatFor(before, typed),
    address = !change && /\s/.test(typed) && addressIn(before)
  if (!change?.text && !address) return false
  if (!overtypeInput(view, typed)) view.dispatch(view.state.tr.insertText(typed).scrollIntoView())
  const end = view.state.selection.from - (change?.withTyped ? 0 : typed.length)
  if (change) replaceBefore(view, change, end)
  else linkBefore(view, before, end)
  return true
}

// פסקה שיש בה רק --- הופכת למפריד, והכתיבה ממשיכה בפסקה שאחריה
function ruleBefore(view, $from) {
  if (view !== docState.view || docState.meta?.leaflet || $from.depth !== 1) return false
  const { parent } = $from
  if (parent.type !== schema.nodes.paragraph || $from.parentOffset !== parent.content.size) return false
  const kind = parent.childCount === 1 && ruleOf(parent.textContent)
  if (!kind) return false
  const at = $from.before()
  const next = schema.nodes.paragraph.create({ ...parent.attrs, id: newId() })
  const tr = view.state.tr.insert($from.after(), next)
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, $from.after() + 1)).scrollIntoView())
  const typed = view.state.doc.nodeAt(at)
  ownStep(view, view.state.tr.replaceWith(at, at + typed.nodeSize, schema.nodes.divider.create({ id: newId(), kind })))
  return true
}

/** לפני ש־Enter פועל. true – ה־Enter כבר בוצע @param {any} view @param {KeyboardEvent} event */
export function enterInput(view, event) {
  const { selection } = view.state
  if (event.isComposing || !view.editable || !view.hasFocus()) return false
  if (!(selection instanceof TextSelection) || !selection.empty) return false
  if (!event.shiftKey && ruleBefore(view, selection.$from)) return true
  const before = textBefore(selection.$from),
    change = correctionFor(before, '') || formatFor(before, '')
  if (change?.text) replaceBefore(view, change, selection.from)
  else linkBefore(view, before, selection.from)
  return false
}
