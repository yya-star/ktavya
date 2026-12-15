// @ts-check
// טורים לפסקה (docs/COLUMNS-PLAN.md). המאפיין attrs.cols של פסקה/כותרת עליונה גובר על הסגנון ועל החיבור.
// ערך ששווה למה שהפסקה הייתה מקבלת בלעדיו נשמר כ־null (כמו החיבור), כדי שלא יישארו ערכים מיותרים.
import { docState } from '../ctx/doc.js'
import { colsActive, colsFor, MAX_COLS } from '../doc/sections.js'
import { toast } from '../ui/dom.js'

/** הטורים של מעבר המקטע הרציף האחרון לפני pos (null = כמו בחיבור) */
function contAt(doc, pos) {
  let c = null
  doc.forEach((n, p) => {
    if (p < pos && n.type.name === 'section_break') c = n.attrs.cols ?? null
  })
  return c
}
/** כמה טורים הבלוק היה מקבל בלי מאפיין משלו */
export function inheritedCols(doc, node, pos) {
  return colsFor(docState.meta, { type: node.type, attrs: { ...node.attrs, cols: null } }, contAt(doc, pos))
}
/** הבלוקים העליונים (פסקה/כותרת) שבבחירה */
function topBlocks(state) {
  const { from, to } = state.selection,
    out = []
  state.doc.nodesBetween(from, Math.max(to, from + 1), (n, pos, parent) => {
    if (parent === state.doc) {
      if (n.type.name === 'paragraph' || n.type.name === 'heading') out.push([n, pos])
      return false
    }
    return true
  })
  return out
}
/** n = 1–6, או null = כמו הסגנון/החיבור */
export function setParaCols(n) {
  if (!docState.meta || !colsActive(docState.meta)) {
    toast('טורים פועלים בפריסת הדפסה ובתבנית "רגיל" (פריסה › צורת הדף)')
    return false
  }
  const v = docState.view,
    { state } = v,
    blocks = topBlocks(state)
  if (!blocks.length) return false
  const tr = state.tr
  for (const [node, pos] of blocks) {
    const want = n == null ? null : Math.max(1, Math.min(MAX_COLS, n))
    const val = want != null && want === inheritedCols(state.doc, node, pos) ? null : want
    if (node.attrs.cols !== val) tr.setNodeMarkup(pos, null, { ...node.attrs, cols: val })
  }
  if (tr.docChanged) v.dispatch(tr)
  v.focus()
  return true
}
/** מספר הטורים בפועל של הפסקה שבסמן */
export function curParaCols() {
  if (!docState.meta || !colsActive(docState.meta) || !docState.view) return 0
  const b = topBlocks(docState.view.state)[0]
  return b ? colsFor(docState.meta, b[0], contAt(docState.view.state.doc, b[1])) : 0
}
export const curParaOwnCols = () => {
  const b = docState.view && topBlocks(docState.view.state)[0]
  return b ? b[0].attrs.cols : null
}
