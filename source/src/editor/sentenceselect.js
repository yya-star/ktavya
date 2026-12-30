// @ts-check
// Ctrl+לחיצה בוחרת את המשפט, כמו ב־Word. קישורים, הפניות והערות מגיה קודמים (xref.js, comments.js)
import { Plugin, TextSelection } from 'prosemirror-state'

// סימן סיום, סוגר או מירכאות וציוני ביאורים שצמודים אליו, והרווח שאחריו
const END = /[.?!…׃]+["”״'׳)\]\ufffc]*(?:\s+|$)/g

/** גבולות המשפט שבמקום at @param {string} text @param {number} at @returns {[number, number]} */
export function sentenceAt(text, at) {
  let from = 0
  for (const m of text.matchAll(END)) {
    const end = m.index + m[0].length
    if (end > at) return [from, end]
    from = end
  }
  return [from, text.length]
}

/** טקסט הפסקה; רכיב שבתוכה (ביאור, שבירת שורה) תופס אותו מספר מקומות כמו במסמך @param {any} block */
function plain(block) {
  let text = ''
  block.forEach(node => (text += node.isText ? node.text : '\ufffc'.repeat(node.nodeSize)))
  return text
}

export const sentencePlugin = new Plugin({
  props: {
    handleClick(view, pos, e) {
      const link = e.target instanceof Element && e.target.closest('a.ky-link')
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.button || link) return false
      const { doc, tr } = view.state,
        $pos = doc.resolve(pos),
        block = $pos.parent
      if (!block.isTextblock || !block.content.size) return false
      const [a, z] = sentenceAt(plain(block), $pos.parentOffset)
      view.dispatch(tr.setSelection(TextSelection.create(doc, $pos.start() + a, $pos.start() + z)))
      return true
    }
  }
})
