// @ts-check
// שדות של פרטי המסמך במקום הסמן: שם החיבור, המחבר, שם הקובץ והתאריך של היום (doc/docfields.js)
import { dateField, docFieldNode, DOC_FIELDS, HEBREW_DATE, LONG_DATE } from '../doc/docfields.js'
import { docState } from '../ctx/doc.js'
import { propsOf } from '../doc/docprops.js'
import { icon } from '../ui/svgicon.js'
import { V, def } from './registry.js'
import { canWrite, commit } from './transaction.js'
import { services } from '../ctx/services.js'

/** מוסיף רכיב בתוך השורה, בעיצוב של הטקסט שבסמן @param {any} view @param {import('prosemirror-model').Node} node */
export function insertInline(view, node) {
  const { state } = view,
    { selection } = state
  if (!selection.$from.parent.inlineContent || !selection.$from.sameParent(selection.$to)) {
    services.toast('יש להציב את הסמן בתוך פסקה אחת.')
    return false
  }
  // שדה שנבחר מוחלף בשדה באותו עיצוב
  const marks = /** @type {any} */ (selection).node?.marks || state.storedMarks || selection.$from.marks()
  return commit(view, state.tr.replaceSelectionWith(node.mark(marks), false))
}

const box = '<path d="M8 4H5v16h3M16 4h3v16h-3"/>'
const FIELD_ICON = icon(box + '<path d="M9 9h6M12 9v7"/>')
const DATE_ICON = icon(box + '<path d="M9 9h6v6H9zM9 11.5h6"/>')

/** ב־Word השדה מציג את המחבר שרשום בקובץ. כשאין, השם שמוצג כאן היה נעלם שם @param {string} to */
function known(to) {
  if (to !== '@author' || !docState.meta.word || propsOf(docState.meta).author) return true
  services.toast('בקובץ הזה לא רשום מחבר. אפשר לרשום אותו בקובץ › מידע והגנה, ואז להוסיף את השדה.')
  return false
}

for (const [to, name] of DOC_FIELDS)
  def('field_' + to.slice(1), name, 'הוספה', () => canWrite(V()) && known(to) && insertInline(V(), docFieldNode(to)), {
    icon: FIELD_ICON,
    desc: 'שדה בתוך הטקסט, שמתעדכן לבד כשהפרט משתנה'
  })
for (const [id, name, to] of [
  ['field_date', 'התאריך (מתעדכן)', dateField(LONG_DATE)],
  ['field_hdate', 'התאריך העברי (מתעדכן)', HEBREW_DATE]
])
  def(id, name, 'הוספה', () => canWrite(V()) && insertInline(V(), docFieldNode(to)), {
    icon: DATE_ICON,
    desc: 'תמיד התאריך של היום שבו פותחים או מדפיסים'
  })
