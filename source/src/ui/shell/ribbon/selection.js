import { docState } from '../../../ctx/doc.js'

// קבוצות שמוצגות רק כשהבחירה מתאימה – כמו לשוניות ההקשר ב־Word
export const CONTEXT_GROUPS = { i_tbl: 'table', i_tlay: 'table', i_img: 'image' }

// "טורים לפסקאות" – רק כשיש טקסט מסומן או כשהפסקה כבר בטורים משלה, כדי לא להפריע לרצף הכתיבה.
// הכפתור "טורים" בקבוצה "טורים ומקטעים" נשאר תמיד
export const SELECTION_GROUPS = { l_cols: () => paraColsContext() }

export function paraColsContext() {
  const sel = docState.view?.state.selection
  if (!sel || docState.activeInner) return false
  if (!sel.empty) return true
  return currentBlock()?.attrs?.cols != null
}

/** מה בבחירה: 'note' (בתוך ביאור), 'image', 'table' או '' */
export function selectionKind() {
  const sel = docState.view?.state.selection
  const table =
    sel?.$from && Array.from({ length: sel.$from.depth }, (_, i) => sel.$from.node(i + 1).type.name).includes('table')
  if (docState.activeInner) return 'note'
  if (sel?.node?.type.name === 'image') return 'image'
  return table || sel?.node?.type.name === 'table' ? 'table' : ''
}

export function activeCommand(command, state) {
  try {
    return !!command.active?.(state)
  } catch {
    return false
  }
}

export function currentBlock() {
  const pos = docState.view?.state.selection.$from
  if (pos)
    for (let depth = pos.depth; depth >= 0; depth--) {
      const node = pos.node(depth)
      if (node.isTextblock) return node
    }
  return null
}

export function currentStyle(block = currentBlock()) {
  if (!block) return null
  return block.type.name === 'heading'
    ? 'h' + block.attrs.level
    : block.attrs.style || docState.meta?.settings.defaultStyle || 'body'
}
