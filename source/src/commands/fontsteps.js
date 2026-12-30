// הגדלה והקטנה של הגופן בשלבים (Ctrl+Shift+> / <): כל קטע מהגודל שלו, כמו ב־Word
import { docState } from '../ctx/doc.js'
import { schema } from '../doc/schema.js'
import { textStyleOf } from '../doc/textstyles.js'
import { V, def } from './registry.js'
import { spansOf } from './textrange.js'

export const FONT_STEPS = [7, 8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 72]
const next = (pt, dir) =>
  (dir > 0 ? FONT_STEPS.find(step => step > pt + 0.01) : FONT_STEPS.filter(step => step < pt - 0.01).at(-1)) || pt

/** הגודל של טקסט: הסימון שעליו, סגנון הטקסט, הפסקה, והסגנון של הפסקה */
function sizeOf(marks, block) {
  const { styles, settings } = docState.meta
  const direct = marks.find(mark => mark.type === schema.marks.size)?.attrs.pt
  const own = direct || styles.wchars?.[textStyleOf(marks)]?.size || block.attrs.size
  if (own) return own
  if (block.type.name === 'note') return styles.para.note?.size || 10.5
  if (block.type.name === 'heading') return styles.heading[block.attrs.level]?.size || 13
  return (styles.para[block.attrs.style || settings.defaultStyle || 'body'] || styles.para.body)?.size || 13
}

function stepFont(dir) {
  const view = V(),
    { state } = view,
    { selection, tr } = state,
    { $from, empty } = selection
  const sized = pt => schema.marks.size.create({ pt })
  if (empty) {
    const marks = state.storedMarks || $from.marks()
    view.dispatch(tr.addStoredMark(sized(next(sizeOf(marks, $from.parent), dir))))
    return true
  }
  for (const [from, to] of spansOf(selection))
    state.doc.nodesBetween(from, to, (node, pos, parent) => {
      if (!node.isText) return
      const size = sizeOf(node.marks, parent)
      tr.addMark(Math.max(from, pos), Math.min(to, pos + node.nodeSize), sized(next(size, dir)))
    })
  view.dispatch(tr)
  return true
}
def('font_grow', 'הגדלת הגופן', 'תווים', () => stepFont(1), { key: 'Mod-Shift-.', icon: 'א<sup>+</sup>' })
def('font_shrink', 'הקטנת הגופן', 'תווים', () => stepFont(-1), { key: 'Mod-Shift-,', icon: 'א<sup>−</sup>' })
