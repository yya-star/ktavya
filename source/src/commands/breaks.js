// הוספת בלוק אחרי הפסקה, ומעבר עמוד או טור בדיוק במקום הסמן, כמו ב־Word: באמצע פסקה היא מתחלקת, בתחילתה המעבר לפניה,
// ובסופה – אחריה. בתוך רשימה או ציטוט המעבר הוא "עמוד חדש לפני הפסקה", כדי שהרשימה והמספור שלה לא ייחתכו.
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { schema } from '../doc/schema.js'
import { newId } from '../util.js'
import { effective } from './format.js'

/** @param {import('prosemirror-model').Node} node @param {(tr: any) => any} [also] שינוי נוסף באותו צעד */
export function insertBlock(node, also = tr => tr) {
  const v = docState.view
  const { state } = v
  const $t = state.selection.$to
  // כשבלוק שלם מסומן (למשל מעבר מקטע) הבחירה מסתיימת ברמת המסמך, ו־after(1) נכשל – מוסיפים במקום הזה
  const pos = $t.depth ? $t.after(1) : $t.pos
  const tr = state.tr.insert(pos, node)
  if (node.isAtom) {
    const after = pos + node.nodeSize
    if (!tr.doc.resolve(after).nodeAfter?.isTextblock) tr.insert(after, schema.nodes.paragraph.create())
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(after + 1, tr.doc.content.size))))
  }
  return done(v, also(tr))
}
function done(view, tr) {
  view.dispatch(tr.scrollIntoView())
  view.focus()
  return true
}

/** ההמשך של פסקה שנחלקה: אותו עיצוב, בלי מה ששייך לתחילת הפסקה */
function restAttrs(node) {
  const attrs = {
    ...node.attrs,
    id: newId(),
    dropcap: null,
    capLook: null,
    cap: null,
    breakBefore: null,
    wl: null,
    sect: null
  }
  const none = { firstIndent: 0, lead: 0, indent2: false }
  for (const key of Object.keys(none)) if (effective(node, key)) attrs[key] = none[key]
  attrs.leadEnd = null
  if (attrs.wnum) attrs.wnum = '0' // פסקה ממוספרת ב־Word: ההמשך בלי מספר משלו
  attrs.numbered = false
  return attrs
}
export const splitAt = (tr, $at) => tr.split($at.pos, 1, [{ type: $at.parent.type, attrs: restAttrs($at.parent) }])
/** מעבר בתוך פסקה של הגוף, לפניה או באמצעה; מחזיר איפה הוא נכנס @param {any} tr @param {any} $at @param {any} node */
export function breakInside(tr, $at, node) {
  const starts = !$at.parentOffset,
    at = starts ? $at.before() : $at.pos + 1
  if (!starts) splitAt(tr, $at)
  tr.insert(at, node)
  return at
}

/** @param {'page_break' | 'column_break' | 'section_break'} type @param {any} [attrs] */
export function insertBreak(type, attrs = {}) {
  const v = docState.view,
    { state } = v,
    $at = state.selection.$to,
    make = () => schema.nodes[type].create({ ...attrs, id: newId() })
  if (!$at.parent.isTextblock) return insertBlock(make())
  const starts = !$at.parentOffset && $at.parent.content.size > 0,
    ends = $at.parentOffset === $at.parent.content.size,
    { tr } = state
  if ($at.depth === 1) {
    if (ends) return insertBlock(make())
    const at = breakInside(tr, $at, make())
    return done(v, tr.setSelection(TextSelection.create(tr.doc, at + 2)))
  }
  for (let d = $at.depth; d > 0; d--) if ($at.node(d).type.spec.tableRole) return insertBlock(make())
  if (type !== 'page_break') return insertBlock(make())
  // בתוך רשימה או ציטוט: הפסקה שאחרי הסמן מתחילה בעמוד חדש
  if (!starts && !ends) splitAt(tr, $at)
  const next = starts ? $at.before() : nextParagraph(tr.doc, $at.pos + 1, $at.end(1))
  if (next == null) return insertBlock(make())
  tr.setNodeAttribute(next, 'breakBefore', 'page')
  return done(v, tr.setSelection(TextSelection.create(tr.doc, starts ? $at.pos : next + 1)))
}
function nextParagraph(doc, from, to) {
  let found = null
  doc.nodesBetween(from, Math.max(from, to), (node, pos) => {
    if (found == null && node.isTextblock && pos >= from) found = pos
    return found == null
  })
  return found
}
