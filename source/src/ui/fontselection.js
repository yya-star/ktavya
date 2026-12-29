import { docState } from '../ctx/doc.js'

export function selectedText(state, fallback) {
  if (!state || state.selection.empty) return fallback
  const { from, to } = state.selection
  return state.doc.textBetween(from, Math.min(to, from + 64), ' ').trim() || fallback
}

export function selectedFont(state, block, office, effects = false) {
  if (office && !state.selection.empty) {
    const result = selectionFont(state, effects)
    if (result) return result
  }
  const marks = state.selection.empty
    ? state.storedMarks || state.selection.$from.marks()
    : state.selection.$from.marks()
  return runFont(marks, block)
}

function runFont(marks, block) {
  const base = blockLook(block)
  return {
    family: marks.find(m => m.type.name === 'font')?.attrs.family || base.font || '',
    pt: marks.find(m => m.type.name === 'size')?.attrs.pt || base.size || ''
  }
}

/** הגופן והגודל של פסקה בלי עיצוב תווים: מאפייני הפסקה, ואחריהם הסגנון שלה */
function blockLook(block) {
  const meta = docState.meta
  if (!block || !meta) return {}
  const st =
    block.type.name === 'heading'
      ? meta.styles.heading?.[block.attrs.level]
      : meta.styles.para?.[block.attrs.style || meta.settings.defaultStyle || 'body']
  return { font: block.attrs.font || st?.font || '', size: block.attrs.size || st?.size || '' }
}

// פסקאות שלמות בבחירה עשויות לכלול אלפי מקטעים. מפסיקים לרדת בעץ ברגע שכל השדות המבוקשים מעורבים.
function selectionFont(state, effects) {
  const { from, to } = state.selection
  let result,
    firstBold,
    firstItalic,
    firstColor,
    done = false
  state.doc.nodesBetween(from, to, (node, pos, parent) => {
    if (done) return false
    if (!node.isText) return !node.isAtom
    const { family, pt } = runFont(node.marks, parent)
    if (effects) {
      const bold = node.marks.some(m => m.type.name === 'bold')
      const italic = node.marks.some(m => m.type.name === 'italic')
      const color = node.marks.find(m => m.type.name === 'color')?.attrs.color
      if (!result) {
        firstBold = bold
        firstItalic = italic
        firstColor = color
      } else {
        if (firstBold !== bold) result.mixedBold = true
        if (firstItalic !== italic) result.mixedItalic = true
        if (firstColor !== color) result.mixedColor = true
      }
    }
    if (!result) result = { family, pt }
    else {
      if (result.family !== family) result.family = ''
      if (result.pt !== pt) result.pt = ''
      done = !result.family && !result.pt && (!effects || (result.mixedBold && result.mixedItalic && result.mixedColor))
    }
  })
  return result
}
