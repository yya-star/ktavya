// @ts-check
// על איזה חלק של החיבור חל שינוי בדף או במספור: כל החיבור, המקטע שבו הסמן, מכאן והלאה, או הטקסט המסומן (שנעשה מקטע
// לעצמו). שינוי בכל החיבור מבטל את מה שנקבע למקטעים באותו עניין, והכול – ההגדרות ומעברי המקטע – בצעד ביטול אחד
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { editorHooks } from '../ctx/editor.js'
import { services } from '../ctx/services.js'
import { SECTION_ATTRS, ownPage } from '../doc/sections.js'
import { schema } from '../doc/schema.js'
import { newId } from '../util.js'
import { plPrintPages } from '../ui/pages/printlayout.js'
import { breakInside } from './breaks.js'

/** @typedef {'doc' | 'section' | 'here' | 'sel'} Scope */
/** @typedef {{ node: import('prosemirror-model').Node, pos: number }} Section */

const opens = n => n.type.name === 'section_break' && n.attrs.start !== 'continuous'

/** מעבר המקטע שפתח את המקטע שבמקום pos, או null במקטע הראשון. מעבר שמסומן עכשיו נחשב למקטע שהוא פותח
 * @param {import('prosemirror-model').Node} doc @param {number} pos @returns {Section | null} */
export function sectionAt(doc, pos) {
  /** @type {Section | null} */
  let found = null
  doc.forEach((node, at) => {
    if (opens(node) && at <= pos) found = { node, pos: at }
  })
  return found
}
export const currentSection = () => {
  const { state } = docState.view
  return sectionAt(state.doc, state.selection.from)
}
/** יש בחיבור יותר ממקטע אחד, ולכן יש משמעות ל"המקטע הזה" */
export const hasSections = (doc = docState.view.state.doc) => doc.children.some((n, i) => i > 0 && opens(n))

/** התחומים שאפשר לבחור עכשיו @param {boolean} [page] שינוי בדף: גם מכאן והלאה, וגם רק לטקסט המסומן
 * @returns {[Scope, string][]} */
export function scopesNow(page = false) {
  const { state } = docState.view
  if (docState.meta.word) return [['doc', 'כל המסמך']]
  return [
    ['doc', 'כל החיבור'],
    .../** @type {[Scope, string][]} */ (hasSections(state.doc) ? [['section', 'המקטע הזה']] : []),
    .../** @type {[Scope, string][]} */ (page && !state.selection.empty ? [['sel', 'הטקסט המסומן']] : []),
    .../** @type {[Scope, string][]} */ (page ? [['here', 'מכאן והלאה']] : [])
  ]
}

/** מה שמקטע חדש לוקח מהמקטע שהוא נמצא בו, כמו ב־Word: הדף, הטורים וצורת המספרים, בלי להתחיל את המספור מחדש
 * @param {Section | null} from */
const inherit = from => {
  const { cols, colGap, colRule, top, bottom, inner, outer, w, h, pnFmt, pnHide } = from?.node.attrs || SECTION_ATTRS
  return { ...SECTION_ATTRS, cols, colGap, colRule, top, bottom, inner, outer, w, h, pnFmt, pnHide }
}
/** מאפייני מעבר מקטע חדש במקום הסמן @param {string} start */
export const newSection = start => ({ ...inherit(currentSection()), start })

/** משנה מאפיינים של המקטע שבו הסמן. למקטע הראשון נוסף מעבר מקטע בראש החיבור, והוא נושא את ההגדרות שלו
 * @param {import('prosemirror-state').Transaction} tr @param {any} values */
function changeSection(tr, values) {
  const now = sectionAt(tr.doc, tr.selection.from)
  if (now) return tr.setNodeMarkup(now.pos, null, { ...now.node.attrs, ...values })
  const first = schema.nodes.section_break.create({ ...SECTION_ATTRS, ...values, id: newId() })
  return tr.insert(0, first)
}
/** הבלוקים המסומנים נעשים מקטע לעצמם, ואחריהם חוזר מה שהיה */
function wrapSelection(tr, values) {
  const { $from, $to } = tr.selection,
    back = inherit(sectionAt(tr.doc, $from.pos)),
    start = $from.depth ? $from.before(1) : $from.pos,
    end = $to.depth ? $to.after(1) : $to.pos,
    make = attrs => schema.nodes.section_break.create({ ...attrs, id: newId() })
  // בסוף החיבור אין אחרי מה לחזור
  if (end < tr.doc.content.size) tr.insert(end, make(back))
  tr.insert(start, make({ ...back, ...values }))
  return tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(tr.mapping.map($from.pos), tr.doc.content.size))))
}
function breakHere(tr, values) {
  const { $from } = tr.selection,
    now = inherit(sectionAt(tr.doc, $from.pos)),
    node = schema.nodes.section_break.create({ ...now, ...values, id: newId() }),
    inside = $from.depth === 1 && $from.parent.isTextblock && $from.parentOffset < $from.parent.content.size
  let at = $from.depth ? $from.after(1) : $from.pos
  if (inside) at = breakInside(tr, $from, node)
  else tr.insert(at, node)
  if (at + 1 === tr.doc.content.size) tr.insert(at + 1, schema.nodes.paragraph.create({ id: newId() }))
  return tr.setSelection(TextSelection.near(tr.doc.resolve(at + 1)))
}

/** דפי הכתיבה כולם באותה מידה, ולכן דף אחר במקטע לא נראה בהם: אומרים איפה הוא נראה */
function tellWhere() {
  services.toast(
    plPrintPages()
      ? 'הדף של המקטע נקבע, אבל דפי הכתיבה וההדפסה שלהם נשארים במידה אחת. כדי להדפיס כל מקטע בדף שלו: ״עימוד בסיסי״ ברשימת התבניות.'
      : 'הדף של המקטע נקבע. הוא נראה בחלונית העמודים ובהדפסה; דפי הכתיבה נשארים במידה אחת.'
  )
}

/** שינוי אחד בתחום שנבחר
 * @param {Scope} scope
 * @param {any} values מאפיינים של מעבר מקטע
 * @param {(meta: any) => void} wholeDoc השינוי בהגדרות החיבור, כשהתחום הוא כל החיבור */
export function applyScoped(scope, values, wholeDoc) {
  const view = docState.view,
    { tr } = view.state
  if (scope === 'section') changeSection(tr, values)
  else if (scope === 'sel') wrapSelection(tr, values)
  else if (scope === 'here') breakHere(tr, values)
  else {
    wholeDoc(docState.meta)
    const keys = Object.keys(values)
    tr.doc.forEach((node, pos) => {
      if (!opens(node) || keys.every(k => node.attrs[k] == null)) return
      tr.setNodeMarkup(pos, null, { ...node.attrs, ...Object.fromEntries(keys.map(k => [k, null])) })
    })
  }
  tr.setMeta('closeHistory$', true) // שני שינויים צמודים הם שני צעדי ביטול
  editorHooks.metaChanged({ tr })
  if (scope !== 'doc' && ownPage({ start: 'page', ...values })) tellWhere()
  view.focus()
  return true
}
