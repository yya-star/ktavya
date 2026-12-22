// Map a click within a printed fragment back to its source. Non-text children
// occupy document positions but do not contribute to the visible text offset.
/**
 * @param {import('prosemirror-model').Node} doc
 * @param {string} id
 * @param {number} textOffset
 * @param {number} start
 * @param {'start' | 'end'} overflow
 */
export function blockPosition(doc, id, textOffset, start, overflow) {
  /** @type {{block:number, cursor:number} | null} */
  let result = null
  doc.descendants((node, pos) => {
    if (result) return false
    if (node.attrs.id !== id) return true
    const base = pos + 1
    let cursor = base
    if (node.isTextblock) {
      let remaining = textOffset
      cursor = base + (overflow === 'end' ? node.content.size : 0)
      let found = false
      node.forEach((child, offset) => {
        if (found || !child.isText || offset + child.nodeSize <= start) return
        const skip = Math.max(0, start - offset)
        const length = child.text.length - skip
        if (remaining > length) remaining -= length
        else {
          cursor = base + offset + skip + remaining
          found = true
        }
      })
    }
    result = { block: pos, cursor: Math.min(cursor, doc.content.size) }
    return false
  })
  return result
}
