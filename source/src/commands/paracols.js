// @ts-check
// טורים לפסקה. המאפיין attrs.cols של פסקה/כותרת עליונה גובר על הסגנון ועל החיבור.
// ערך ששווה למה שהפסקה הייתה מקבלת בלעדיו נשמר כ־null (כמו החיבור), כדי שלא יישארו ערכים מיותרים.
import { docState } from '../ctx/doc.js'
import { chosenCols, colsActive, colsSettable, MAX_COLS } from '../doc/sections.js'
import { toast } from '../ui/dom.js'

/** כשהעימוד הנוכחי לא מציג טורים בטקסט הראשי */
export const COLS_KEPT =
  'הטורים של הטקסט הראשי נשמרים בחיבור ויופיעו בעימוד בסיסי ובפריסת הדפסה. העימוד הנוכחי לא ישתנה.'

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
  return chosenCols(docState.meta, { type: node.type, attrs: { ...node.attrs, cols: null } }, contAt(doc, pos))
}
/** הבלוקים העליונים (פסקה/כותרת) שבבחירה */
function topBlocks(state) {
  const { from, to } = state.selection,
    out = []
  // סמן אחרי הבלוק האחרון (תמונה או טבלה בסוף המסמך) – אין אחריו כלום
  const end = Math.min(Math.max(to, from + 1), state.doc.content.size)
  state.doc.nodesBetween(from, end, (n, pos, parent) => {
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
  if (!docState.meta || !colsSettable(docState.meta)) {
    toast('במסמך הזה אין טורים לפסקה.')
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
  if (tr.docChanged) {
    v.dispatch(tr)
    if (!colsActive(docState.meta)) toast(COLS_KEPT)
  }
  v.focus()
  return true
}
/** מספר הטורים בפועל של הפסקה שבסמן */
export function curParaCols() {
  if (!docState.meta || !colsSettable(docState.meta) || !docState.view) return 0
  const b = topBlocks(docState.view.state)[0]
  return b ? chosenCols(docState.meta, b[0], contAt(docState.view.state.doc, b[1])) : 0
}
export const curParaOwnCols = () => {
  const b = docState.view && topBlocks(docState.view.state)[0]
  return b ? b[0].attrs.cols : null
}
