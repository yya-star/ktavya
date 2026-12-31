// @ts-check
// השורות שיכולות להיות פריטים בלי עטיפה (doc/flatlist.js): הפסקאות שבתאי הטבלאות, והשורות של ביאור
import { cleanItem } from './flatlist.js'

/** @typedef {import('./flatlist.js').FlatItem} FlatItem */
/** @typedef {{ li: FlatItem | null, scope: any, table?: any, on: boolean, pos: number, node: any }} Line on – השורה נבחרה.
 * בתא: node הפסקה ו־pos המקום שלה; בביאור: pos תחילת השורה ו־node סימן הרשימה שעומד בה, אם יש */

/** @param {any} node */
export const isCell = node => /^table_(cell|header)$/.test(node.type.name)
/** התא של המיקום, או null @param {import('prosemirror-model').ResolvedPos} $pos */
export function cellOf($pos) {
  for (let d = $pos.depth; d > 0; d--) if (isCell($pos.node(d))) return $pos.node(d)
  return null
}

/** כל הפסקאות שבתאי הטבלאות @param {any} doc @param {[number, number][]} [spans] מה שנבחר @returns {Line[]} */
export function cellLines(doc, spans = []) {
  /** @type {Line[]} */
  const out = []
  /** @type {any} */
  let table = null
  doc.descendants((node, pos, parent) => {
    if (node.type.name === 'table') table = node
    if (!node.isTextblock) return !node.isLeaf
    if (isCell(parent)) {
      const end = pos + node.nodeSize
      out.push({
        li: cleanItem(node.attrs.li),
        scope: parent,
        table,
        on: spans.some(([a, z]) => a < end && z > pos),
        pos,
        node
      })
    }
    return false
  })
  return out
}

/** השורות של ביאור @param {any} note @param {number} [start] המקום של תחילת התוכן @param {[number, number][]} [spans]
 * @returns {Line[]} */
export function noteLines(note, start = 0, spans = []) {
  /** @type {Line[]} */
  const out = []
  const open = (at, first) => {
    // סימן שנמחק במעקב מוצג עד שהמחיקה מתקבלת, אבל השורה כבר אינה פריט
    const node =
      first?.type.name === 'list_mark' && cleanItem(first.attrs.li) && !first.marks.some(m => m.type.name === 'del')
        ? first
        : null
    out.push({ li: cleanItem(node?.attrs.li), scope: note, on: false, pos: start + at, node })
  }
  open(0, note.firstChild)
  note.forEach((child, off, i) => child.type.name === 'hard_break' && open(off + 1, note.maybeChild(i + 1)))
  out.forEach((line, i) => {
    const end = i + 1 < out.length ? out[i + 1].pos - 1 : start + note.content.size
    line.on = spans.some(([a, z]) => a <= end && z >= line.pos)
  })
  return out
}
