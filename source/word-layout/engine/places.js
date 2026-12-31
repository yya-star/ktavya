// Offsets in a block of Roshem against offsets in the text of Word. In Word a note is one character, and in Roshem it
// takes the size of its content. The label of a numbered list is text in Roshem only.

/** Offset in the block for the character `at` of the paragraph in Word */
export function docOffset(block, at, label = 0) {
  let left = at + label,
    out = block.content.size
  block.forEach((child, off) => {
    if (left < 0) return
    const size = child.isText ? child.nodeSize : 1
    if (left < size || (left === size && off + child.nodeSize === block.content.size)) {
      out = child.isText ? off + left : left ? off + child.nodeSize : off
      left = -1
    } else left -= size
  })
  return Math.max(0, out)
}

/** The characters between `from` and `to` in the block; `text` leaves out notes and line breaks */
export function sourceOffset(block, to, from = 0, text = false) {
  let count = 0
  block.forEach((child, off) => {
    if (child.isText) count += Math.max(0, Math.min(to, off + child.nodeSize) - Math.max(from, off))
    else if (!text && off >= from && off < to) count++
  })
  return count
}

/** The characters of Word from `from` until `letters` letters have passed */
sourceOffset.after = (block, from, letters) => {
  let count = 0,
    left = letters,
    done = false
  block.forEach((child, off) => {
    if (done || off + child.nodeSize <= from) return
    if (!child.isText) {
      if (left > 0) count++
      return
    }
    const size = child.nodeSize - Math.max(0, from - off),
      take = Math.min(size, left)
    count += take
    left -= take
    done = left <= 0
  })
  return count
}
