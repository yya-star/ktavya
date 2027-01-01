// @ts-check
// טבלה מורכבת של Word היא רצף של שורות שמורות בפסקה אחת (word/tableobject.js). הסמן לא עומד בין שתי שורות שלה: אות
// שהייתה נכתבת שם הייתה מחלקת את הטבלה לשתיים. הוא עובר אל אחרי הטבלה, או אל לפניה כשהולכים אחורה.
import { Plugin, TextSelection } from 'prosemirror-state'

const tableOf = node => node?.attrs.grid?.table

/** המקום שמחוץ לטבלה, או null כשהסמן אינו בין שתי שורות @param {any} $pos @param {boolean} back */
function outside($pos, back) {
  const table = tableOf($pos.nodeBefore)
  if (!table || tableOf($pos.nodeAfter) !== table) return null
  const { parent } = $pos,
    step = back ? -1 : 1
  let index = $pos.index(),
    pos = $pos.pos
  for (;;) {
    const next = parent.maybeChild(back ? index - 1 : index)
    if (tableOf(next) !== table) return pos
    pos += step * next.nodeSize
    index += step
  }
}

export const tableRowsPlugin = new Plugin({
  appendTransaction(trs, old, { selection, tr }) {
    if (!selection.$cursor || !trs.some(t => t.selectionSet || t.docChanged)) return null
    const back = !trs.some(t => t.docChanged) && selection.from < old.selection.from,
      at = outside(selection.$cursor, back)
    return at === null ? null : tr.setSelection(TextSelection.create(tr.doc, at)).setMeta('addToHistory', false)
  }
})
