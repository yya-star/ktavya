// @ts-check
// ממקום שנלחץ בעמוד של תצוגת העימוד למקום באותה פסקה או הערה במסמך Word. בעותק יש תווית מספור שאין במסמך, ובמקום תיבת
// טקסט – הטקסט שלה, ולכן המקומות אינם שווים
import { sourceId } from './copy.js'

/** @typedef {import('prosemirror-model').Node} Node */

/** פסקה או הערה לפי המזהה @param {Node} doc @param {string} id @returns {{ node: Node, pos: number } | null} */
export function byId(doc, id) {
  /** @type {{ node: Node, pos: number } | null} */
  let found = null
  doc.descendants((node, pos) => {
    if (!found && node.attrs.id === id) found = { node, pos }
    return !found
  })
  return found
}

/** המקום בתוכן של הפסקה: chars תווים של טקסט אחרי start (המקום שבו מתחיל החלק שבעמוד הזה)
 * @param {Node} node @param {number} chars @param {number} start */
function contentOffset(node, chars, start) {
  let at = start,
    left = chars,
    found = false
  node.forEach((child, offset) => {
    if (found || !child.isText || offset + child.nodeSize <= start) return
    const from = Math.max(offset, start),
      length = offset + child.nodeSize - from
    at = from + Math.min(left, length)
    if (left <= length) found = true
    left -= length
  })
  return at
}

/** כמה מקומות תופס רכיב של המסמך בעותק @param {Node} child */
const sizeInCopy = child =>
  child.type.name === 'word_object' && !child.attrs.src ? (child.attrs.label || 'תמונה').length : child.nodeSize

/**
 * @param {Node} copy המסמך שעומד @param {Node} doc המסמך הפתוח
 * @param {string} id המזהה בעמוד @param {number} chars כמה תווים מתחילת החלק שבעמוד @param {number} start
 * @returns {{ id: string, note: boolean, pos: number, offset: number } | null} pos – המקום של הפסקה או ההערה במסמך;
 *   null – היא כבר לא קיימת
 */
export function placeInSource(copy, doc, id, chars, start) {
  const own = sourceId(id),
    at = byId(doc, own),
    made = byId(copy, id)
  if (!at || !made) return null
  const place = { id: own, note: at.node.type.name === 'note', pos: at.pos, offset: 0 }
  // שורה של טבלה מורכבת: במסמך היא אובייקט אחד
  if (id !== own || !at.node.inlineContent) return place
  let left = contentOffset(made.node, chars, start)
  if (made.node.firstChild?.type.name === 'list_mark' && at.node.firstChild?.type.name !== 'list_mark') left--
  left = Math.max(0, left)
  for (const child of at.node.children) {
    const size = sizeInCopy(child)
    if (left < size || (child.isText && left === size)) {
      if (child.isText) place.offset += left
      return place
    }
    left -= size
    place.offset += child.nodeSize
  }
  return place
}
