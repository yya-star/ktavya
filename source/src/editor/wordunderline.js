// @ts-check
// קו תחתון למילים בלבד: הסימון יורד מהרווחים שבתוכו, גם כשמקלידים או מדביקים. אחרי רווח שהוקלד המילה הבאה ממשיכה עם הקו.
import { Plugin } from 'prosemirror-state'
import { WORDS_ONLY } from '../doc/underline.js'

/** מה ששונה בטרנזקציות, במקומות שבמסמך החדש @param {readonly any[]} trs @returns {[number, number] | null} */
function changedRange(trs) {
  /** @type {[number, number] | null} */
  let range = null
  for (const tr of trs)
    tr.steps.forEach((step, i) => {
      const map = tr.mapping.maps[i],
        spans = [range, step.from == null ? null : [step.from, step.to]].filter(s => !!s)
      if (spans.length)
        range = [Math.min(...spans.map(s => map.map(s[0], -1))), Math.max(...spans.map(s => map.map(s[1], 1)))]
    })
  return range
}

export const wordUnderlinePlugin = new Plugin({
  appendTransaction(trs, _old, state) {
    const range = trs.some(tr => tr.docChanged) && changedRange(trs)
    if (!range) return null
    const size = state.doc.content.size,
      tr = state.tr,
      at = state.selection.empty ? state.selection.from : -1
    /** @type {any} */
    let line = null // הסימון של הרווח שלפני הסמן
    state.doc.nodesBetween(range[0], Math.min(range[1], size), (node, pos) => {
      if (!node.isText) return true
      const mark = node.marks.find(m => m.type.name === 'underline' && m.attrs.kind === WORDS_ONLY)
      if (!mark) return false
      for (const gap of node.text.matchAll(/\s+/g)) {
        const start = pos + gap.index,
          end = start + gap[0].length
        tr.removeMark(start, end, mark)
        if (end === at) line = mark
      }
      return false
    })
    if (!tr.docChanged) return null
    if (line) tr.setStoredMarks(line.addToSet(state.storedMarks || state.selection.$from.marks()))
    return tr
  }
})
